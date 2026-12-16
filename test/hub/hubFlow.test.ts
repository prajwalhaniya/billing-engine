import "reflect-metadata";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { after, before, describe, it } from "node:test";
import pg from "pg";
import type { DataSource } from "typeorm";
import { APP_WEBHOOK_SIGNATURE_HEADER, verifyAppWebhook } from "../../src/hub/appWebhookSignature.js";
import type { HubConfig } from "../../src/hub/config.js";
import { createHubApp } from "../../src/hub/http/createHubApp.js";
import { createHubBillingService, createHubDataSource } from "../../src/hub/hubRuntime.js";
import { createJobHandlers } from "../../src/hub/jobs/jobHandlers.js";
import type { OutgoingEmail } from "../../src/hub/mail/mailer.js";
import { claimDueJobs, markJobCompleted } from "../../src/hub/jobs/jobQueue.js";
import { buildWebhookEvent, FakeProvider, silentLogger } from "../fakes.js";

const adminDatabaseUrl = process.env.TEST_DATABASE_URL;

interface ReceivedCallback {
    rawBody: string;
    signature: string | undefined;
}

class TestClient {
    private sessionCookie = "";

    constructor(private readonly baseUrl: string) {}

    async request(method: string, path: string, options: { body?: unknown; apiKey?: string } = {}) {
        const headers: Record<string, string> = {};
        if (options.body !== undefined) headers["content-type"] = "application/json";
        if (this.sessionCookie) headers.cookie = this.sessionCookie;
        if (options.apiKey) headers.authorization = `Bearer ${options.apiKey}`;

        const response = await fetch(`${this.baseUrl}${path}`, {
            method,
            headers,
            body: options.body === undefined ? undefined : JSON.stringify(options.body),
        });
        const setCookie = response.headers.get("set-cookie");
        if (setCookie) this.sessionCookie = setCookie.split(";")[0];

        const text = await response.text();
        const isJson = response.headers.get("content-type")?.includes("application/json");
        return { status: response.status, body: isJson && text ? JSON.parse(text) : text };
    }
}

describe("billing hub end to end", { skip: adminDatabaseUrl ? false : "set TEST_DATABASE_URL to run" }, () => {
    const databaseName = `billing_hub_test_${randomBytes(4).toString("hex")}`;
    const provider = new FakeProvider();
    const sentEmails: OutgoingEmail[] = [];
    const receivedCallbacks: ReceivedCallback[] = [];
    let callbackStatus = 200;

    let dataSource: DataSource;
    let hubServer: Server;
    let callbackServer: Server;
    let client: TestClient;
    let callbackUrl: string;
    let runDueJobs: () => Promise<void>;

    before(async () => {
        await runAdminQuery(`CREATE DATABASE ${databaseName}`);
        const databaseUrl = withDatabase(adminDatabaseUrl!, databaseName);
        dataSource = createHubDataSource(databaseUrl);
        await dataSource.initialize();
        await dataSource.runMigrations();

        callbackServer = await listen(
            createServer((request, response) => {
                let rawBody = "";
                request.on("data", (chunk) => (rawBody += chunk));
                request.on("end", () => {
                    receivedCallbacks.push({ rawBody, signature: request.headers[APP_WEBHOOK_SIGNATURE_HEADER] as string });
                    response.writeHead(callbackStatus).end();
                });
            }),
        );
        callbackUrl = `http://127.0.0.1:${(callbackServer.address() as AddressInfo).port}/billing-events`;

        const config: HubConfig = {
            databaseUrl,
            publicUrl: "https://pay.example.com",
            sessionSecret: "a".repeat(40),
            useSecureCookies: false,
            port: 0,
            trustProxy: "loopback",
            dashboardDir: "/nonexistent",
            captureAuthorizedPayments: false,
            razorpay: { keyId: "rzp_test", keySecret: "secret", webhookSecret: "whsec" },
            mail: null,
        };
        const billing = createHubBillingService({ dataSource, providers: [provider], logger: silentLogger, captureAuthorizedPayments: false });
        hubServer = await listen(createServer(createHubApp({ config, dataSource, billing, logger: silentLogger })));
        client = new TestClient(`http://127.0.0.1:${(hubServer.address() as AddressInfo).port}`);

        const handlers = createJobHandlers({
            dataSource,
            logger: silentLogger,
            mailer: { send: async (email) => void sentEmails.push(email) },
        });
        runDueJobs = async () => {
            for (const job of await claimDueJobs(dataSource, 50)) {
                await handlers[job.type](job.payload);
                await markJobCompleted(dataSource, job.id);
            }
        };
    });

    after(async () => {
        hubServer?.close();
        callbackServer?.close();
        await dataSource?.destroy();
        await runAdminQuery(`DROP DATABASE IF EXISTS ${databaseName}`);
    });

    let appId: string;
    let planId: string;
    let apiKey: string;
    let orderId: string;

    it("when no admin exists, asks for setup and then allows only one setup", async () => {
        const session = await client.request("GET", "/dashboard/api/auth/session");
        assert.deepEqual(session.body, { authenticated: false, needsSetup: true, username: null });

        const setup = await client.request("POST", "/dashboard/api/auth/setup", {
            body: { username: "owner", password: "long enough password" },
        });
        assert.equal(setup.status, 200);

        const secondSetup = await client.request("POST", "/dashboard/api/auth/setup", {
            body: { username: "intruder", password: "long enough password" },
        });
        assert.equal(secondSetup.status, 409);
    });

    it("when signed out, rejects dashboard requests", async () => {
        const anonymous = new TestClient(client["baseUrl"]);

        const response = await anonymous.request("GET", "/dashboard/api/apps");

        assert.equal(response.status, 401);
    });

    it("when the admin creates an app, a plan and an API key, they are listed", async () => {
        const app = await client.request("POST", "/dashboard/api/apps", {
            body: { name: "LinkiFyi", domain: "https://linkifyi.com", callbackUrl },
        });
        assert.equal(app.status, 201);
        assert.match(app.body.webhookSecret, /^whsec_/);
        appId = app.body.id;

        const plan = await client.request("POST", `/dashboard/api/apps/${appId}/plans`, {
            body: {
                name: "Pro",
                amountMinor: 49900,
                currency: "inr",
                billingInterval: "monthly",
                features: ["Unlimited links", "<b>Custom</b> domain"],
            },
        });
        assert.equal(plan.status, 201);
        assert.deepEqual(plan.body.features, ["Unlimited links", "<b>Custom</b> domain"]);
        assert.equal(plan.body.currency, "INR");
        planId = plan.body.id;

        const key = await client.request("POST", `/dashboard/api/apps/${appId}/api-key`);
        apiKey = key.body.apiKey;
        assert.match(apiKey, /^sk_[0-9a-f]{12}_[0-9a-f]{48}$/);
    });

    it("when the app calls the API without a valid key, responds 401", async () => {
        const response = await client.request("GET", "/v1/plans", { apiKey: "sk_000000000000_" + "0".repeat(48) });

        assert.equal(response.status, 401);
    });

    it("when the app starts a checkout, the price comes from the plan", async () => {
        const plans = await client.request("GET", "/v1/plans", { apiKey });
        assert.equal(plans.body.plans.length, 1);

        const checkout = await client.request("POST", "/v1/checkout", {
            apiKey,
            body: { planId, customer: { email: "Asha@Example.com", name: "Asha", externalId: "user_42" } },
        });

        assert.equal(checkout.status, 201);
        assert.equal(checkout.body.amountMinor, 49900);
        assert.equal(provider.createdOrders.at(-1)?.amountMinor, 49900);
        assert.equal(provider.createdOrders.at(-1)?.notes.appId, appId);
        orderId = checkout.body.orderId;
    });

    it("when the payment webhook arrives, activates the subscription for the app's user", async () => {
        provider.nextWebhookEvent = buildWebhookEvent({ providerOrderId: "order_1", amountMinor: 49900, providerPaymentId: "pay_42" });

        const webhook = await client.request("POST", "/webhooks/fakepay", { body: {} });
        assert.equal(webhook.body.status, "processed");

        const lookup = await client.request("GET", "/v1/subscription?externalId=user_42", { apiKey });
        assert.equal(lookup.body.subscription.status, "active");
        assert.equal(lookup.body.subscription.planName, "Pro");

        const byEmail = await client.request("GET", "/v1/subscription?email=asha@example.com", { apiKey });
        assert.equal(byEmail.body.subscription.planId, planId);
    });

    it("when jobs run, emails the invoice to the buyer and sends a signed event to the app", async () => {
        await runDueJobs();

        assert.equal(sentEmails.length, 1);
        assert.equal(sentEmails[0].to, "asha@example.com");
        assert.match(sentEmails[0].html, /LinkiFyi · Pro/);

        assert.equal(receivedCallbacks.length, 1);
        const [callback] = receivedCallbacks;
        assert.equal(verifyAppWebhook({ rawBody: callback.rawBody, signatureHeader: callback.signature, secret: await webhookSecret(appId) }), true);
        const event = JSON.parse(callback.rawBody);
        assert.equal(event.type, "subscription.activated");
        assert.equal(event.data.customer.externalId, "user_42");
    });

    it("when the app's callback fails, keeps the job for a later retry", async () => {
        callbackStatus = 500;
        provider.nextWebhookEvent = buildWebhookEvent({ type: "payment.refunded", providerEventName: "refund.processed", providerOrderId: "order_1", amountMinor: 49900 });
        await client.request("POST", "/webhooks/fakepay", { body: {} });

        const handlers = createJobHandlers({ dataSource, logger: silentLogger, mailer: null });
        const [job] = await claimDueJobs(dataSource, 10);
        await assert.rejects(handlers[job.type](job.payload), /answered 500/);
        callbackStatus = 200;

        const refunded = await client.request("GET", "/v1/subscription?externalId=user_42", { apiKey });
        assert.equal(refunded.body.subscription.status, "cancelled");
    });

    it("when another app's key asks for the order, responds 404", async () => {
        const otherApp = await client.request("POST", "/dashboard/api/apps", { body: { name: "Lexi4", domain: "lexi4.com" } });
        const otherKey = await client.request("POST", `/dashboard/api/apps/${otherApp.body.id}/api-key`);

        const ownOrder = await client.request("GET", `/v1/orders/${orderId}`, { apiKey });
        const foreignOrder = await client.request("GET", `/v1/orders/${orderId}`, { apiKey: otherKey.body.apiKey });

        assert.equal(ownOrder.status, 200);
        assert.equal(foreignOrder.status, 404);
    });

    it("when the dashboard asks for the overview, includes payments from every app", async () => {
        const overview = await client.request("GET", "/dashboard/api/overview");
        const payments = await client.request("GET", "/dashboard/api/payments");
        const customers = await client.request("GET", "/dashboard/api/customers");

        assert.deepEqual(overview.body.revenueByApp.map((row: { appName: string }) => row.appName), []);
        assert.equal(payments.body.total, 1);
        assert.equal(payments.body.data[0].status, "refunded");
        assert.equal(customers.body.data[0].email, "asha@example.com");
        assert.equal(overview.body.customers, 1);
    });

    it("when the hosted pricing page is opened, escapes the app name and lists active plans", async () => {
        await client.request("PATCH", `/dashboard/api/apps/${appId}`, { body: { name: "<b>Link</b>" } });

        const page = await client.request("GET", `/pay/${appId}`);

        assert.equal(page.status, 200);
        assert.match(page.body, /&lt;b&gt;Link&lt;\/b&gt;/);
        assert.match(page.body, /data-plan-id="[0-9a-f-]{36}"/);
    });

    it("when the plan has features and the app has page text, shows them escaped on the pricing page", async () => {
        await client.request("PATCH", `/dashboard/api/apps/${appId}`, {
            body: { pricingHeadline: "Pick your plan", pricingSubtitle: "Cancel <i>anytime</i>" },
        });

        const page = await client.request("GET", `/pay/${appId}`);

        assert.match(page.body, /<h1>Pick your plan<\/h1>/);
        assert.match(page.body, /Cancel &lt;i&gt;anytime&lt;\/i&gt;/);
        assert.match(page.body, /<li>Unlimited links<\/li><li>&lt;b&gt;Custom&lt;\/b&gt; domain<\/li>/);
    });

    it("when a plan is paused and resumed, keeps its features", async () => {
        await client.request("PATCH", `/dashboard/api/plans/${planId}`, { body: { isActive: false } });
        const resumed = await client.request("PATCH", `/dashboard/api/plans/${planId}`, { body: { isActive: true } });

        assert.deepEqual(resumed.body.features, ["Unlimited links", "<b>Custom</b> domain"]);
    });

    it("when a plan is archived, the app can no longer sell it", async () => {
        await client.request("DELETE", `/dashboard/api/plans/${planId}`);

        const checkout = await client.request("POST", "/v1/checkout", {
            apiKey,
            body: { planId, customer: { email: "new@example.com" } },
        });

        assert.equal(checkout.status, 404);
    });

    it("when the entities are compared with the migrated schema, finds no drift", async () => {
        const pendingChanges = await dataSource.driver.createSchemaBuilder().log();

        assert.deepEqual(pendingChanges.upQueries.map((query) => query.query), []);
    });

    async function webhookSecret(id: string): Promise<string> {
        const app = await client.request("GET", `/dashboard/api/apps/${id}`);
        return app.body.webhookSecret;
    }
});

async function runAdminQuery(sql: string): Promise<void> {
    const adminClient = new pg.Client({ connectionString: adminDatabaseUrl });
    await adminClient.connect();
    try {
        await adminClient.query(sql);
    } finally {
        await adminClient.end();
    }
}

function withDatabase(databaseUrl: string, databaseName: string): string {
    const url = new URL(databaseUrl);
    url.pathname = `/${databaseName}`;
    return url.toString();
}

function listen(server: Server): Promise<Server> {
    return new Promise((resolve) => server.listen(0, "127.0.0.1", () => resolve(server)));
}
