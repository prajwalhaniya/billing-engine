import "reflect-metadata";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { after, before, describe, it } from "node:test";
import pg from "pg";
import type { DataSource } from "typeorm";
import { APP_WEBHOOK_SIGNATURE_HEADER, verifyAppWebhook } from "../../src/core/appWebhookSignature.js";
import type { ServerConfig } from "../../src/core/config.js";
import { createServerApp } from "../../src/core/http/createServerApp.js";
import { createServerBillingService, createServerDataSource } from "../../src/core/serverRuntime.js";
import { TypeOrmBillingRepository } from "../../src/data-access/TypeOrmBillingRepository.js";
import { createJobHandlers } from "../../src/core/jobs/jobHandlers.js";
import type { OutgoingEmail } from "../../src/core/mail/mailer.js";
import { claimDueJobs, markJobCompleted } from "../../src/core/jobs/jobQueue.js";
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

describe("billing server end to end", { skip: adminDatabaseUrl ? false : "set TEST_DATABASE_URL to run" }, () => {
    const databaseName = `billing_server_test_${randomBytes(4).toString("hex")}`;
    const provider = new FakeProvider();
    const sentEmails: OutgoingEmail[] = [];
    const receivedCallbacks: ReceivedCallback[] = [];
    let callbackStatus = 200;

    let dataSource: DataSource;
    let billingServer: Server;
    let callbackServer: Server;
    let client: TestClient;
    let callbackUrl: string;
    let runDueJobs: () => Promise<void>;

    before(async () => {
        await runAdminQuery(`CREATE DATABASE ${databaseName}`);
        const databaseUrl = withDatabase(adminDatabaseUrl!, databaseName);
        dataSource = createServerDataSource(databaseUrl);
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

        const config: ServerConfig = {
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
        const billing = createServerBillingService({ dataSource, providers: [provider], logger: silentLogger, captureAuthorizedPayments: false });
        billingServer = await listen(createServer(createServerApp({ config, dataSource, billing, logger: silentLogger })));
        client = new TestClient(`http://127.0.0.1:${(billingServer.address() as AddressInfo).port}`);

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
        billingServer?.close();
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
            body: { planId, subscriber: { email: "Asha@Example.com", name: "Asha", externalId: "user_42" } },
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
        assert.equal(event.data.subscriber.externalId, "user_42");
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
        const subscribers = await client.request("GET", "/dashboard/api/subscribers");

        assert.deepEqual(overview.body.revenueByApp.map((row: { appName: string }) => row.appName), []);
        assert.equal(payments.body.total, 1);
        assert.equal(payments.body.data[0].status, "refunded");
        assert.equal(subscribers.body.data[0].email, "asha@example.com");
        assert.equal(overview.body.subscribers, 1);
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

    it("when the app registers a user, creates the subscriber once and updates it after", async () => {
        const created = await client.request("PUT", "/v1/subscribers/user_7", {
            apiKey,
            body: { email: "Ravi@Example.com", name: "Ravi" },
        });
        const updated = await client.request("PUT", "/v1/subscribers/user_7", {
            apiKey,
            body: { email: "ravi@example.com", name: "Ravi K" },
        });

        assert.equal(created.status, 201);
        assert.equal(created.body.subscriber.email, "ravi@example.com");
        assert.equal(updated.status, 200);
        assert.equal(updated.body.subscriber.id, created.body.subscriber.id);
        assert.equal(updated.body.subscriber.name, "Ravi K");
    });

    it("when a user never subscribed, the status check answers none instead of 404", async () => {
        const registered = await client.request("GET", "/v1/subscribers/user_7/subscription", { apiKey });
        const unknown = await client.request("GET", "/v1/subscribers/nobody/subscription", { apiKey });

        assert.equal(registered.status, 200);
        assert.equal(registered.body.subscription.status, "none");
        assert.equal(unknown.body.subscription.status, "none");
    });

    it("when a pricing page buyer is later registered by the app with the same email, links the two", async () => {
        await client.request("POST", `/pay/${appId}/checkout`, { body: { planId, name: "Meera", email: "meera@example.com" } });

        const linked = await client.request("PUT", "/v1/subscribers/user_8", { apiKey, body: { email: "Meera@example.com" } });

        assert.equal(linked.status, 200);
        assert.equal(linked.body.subscriber.externalId, "user_8");
        assert.equal(linked.body.subscriber.name, "Meera");
    });

    it("when an email already belongs to another app user, responds 409", async () => {
        const response = await client.request("PUT", "/v1/subscribers/user_9", { apiKey, body: { email: "ravi@example.com" } });

        assert.equal(response.status, 409);
        assert.equal(response.body.error.code, "conflict");
    });

    it("when the app looks a subscriber up by email, finds it whatever the letter case", async () => {
        const found = await client.request("GET", "/v1/subscribers?email=RAVI@example.com", { apiKey });
        const missing = await client.request("GET", "/v1/subscribers?email=nobody@example.com", { apiKey });

        assert.equal(found.status, 200);
        assert.equal(found.body.subscribers.length, 1);
        assert.equal(found.body.subscribers[0].subscriber.externalId, "user_7");
        assert.equal(found.body.subscribers[0].subscription.status, "none");
        assert.deepEqual(missing.body, { subscribers: [], nextCursor: null });
    });

    it("when the app looks a subscriber up by phone, matches the digits with or without a country code", async () => {
        await client.request("PUT", "/v1/subscribers/user_10", { apiKey, body: { email: "kiran@example.com", phone: "+91 98450 12345" } });

        const local = await client.request("GET", `/v1/subscribers?phone=${encodeURIComponent("98450-12345")}`, { apiKey });
        const international = await client.request("GET", `/v1/subscribers?phone=${encodeURIComponent("+919845012345")}`, { apiKey });
        const otherNumber = await client.request("GET", "/v1/subscribers?phone=9845099999", { apiKey });

        assert.deepEqual(local.body.subscribers.map((match: { subscriber: { externalId: string } }) => match.subscriber.externalId), ["user_10"]);
        assert.equal(international.body.subscribers.length, 1);
        assert.deepEqual(otherNumber.body.subscribers, []);
    });

    it("when the list query is not valid, responds 400", async () => {
        const both = await client.request("GET", "/v1/subscribers?email=ravi@example.com&phone=9845012345", { apiKey });
        const shortPhone = await client.request("GET", "/v1/subscribers?phone=12345", { apiKey });
        const tooLarge = await client.request("GET", "/v1/subscribers?limit=101", { apiKey });
        const forgedCursor = await client.request("GET", "/v1/subscribers?cursor=not-a-cursor", { apiKey });

        assert.equal(both.status, 400);
        assert.equal(shortPhone.status, 400);
        assert.equal(tooLarge.status, 400);
        assert.equal(forgedCursor.status, 400);
    });

    it("when the app pages through all subscribers, gets each one exactly once, oldest first", async () => {
        for (let index = 0; index < 5; index++) {
            await client.request("PUT", `/v1/subscribers/bulk_${index}`, { apiKey, body: { email: `bulk${index}@example.com` } });
        }
        const everyoneAtOnce = await client.request("GET", "/v1/subscribers?limit=100", { apiKey });

        const pagedIds: string[] = [];
        let cursor: string | null = null;
        let requests = 0;
        do {
            const query: string = cursor ? `?limit=2&cursor=${encodeURIComponent(cursor)}` : "?limit=2";
            const page = await client.request("GET", `/v1/subscribers${query}`, { apiKey });
            assert.ok(page.body.subscribers.length <= 2);
            pagedIds.push(...page.body.subscribers.map((match: { subscriber: { id: string } }) => match.subscriber.id));
            cursor = page.body.nextCursor;
            requests++;
        } while (cursor && requests < 50);

        const expectedIds = everyoneAtOnce.body.subscribers.map((match: { subscriber: { id: string } }) => match.subscriber.id);
        assert.equal(everyoneAtOnce.body.nextCursor, null);
        assert.ok(expectedIds.length >= 5);
        assert.deepEqual(pagedIds, expectedIds);
        assert.equal(new Set(pagedIds).size, pagedIds.length);
        assert.equal(requests, Math.ceil(expectedIds.length / 2));
    });

    it("when subscribers are listed, each item carries its subscription", async () => {
        const page = await client.request("GET", "/v1/subscribers?limit=100", { apiKey });

        const asha = page.body.subscribers.find((match: { subscriber: { externalId: string } }) => match.subscriber.externalId === "user_42");
        assert.equal(asha.subscription.planId, planId);
        assert.ok(["active", "cancelled"].includes(asha.subscription.status));
    });

    it("when another app looks up the same email, finds nothing", async () => {
        const otherApp = await client.request("POST", "/dashboard/api/apps", { body: { name: "Lookup isolation", domain: "isolation.example" } });
        const otherKey = await client.request("POST", `/dashboard/api/apps/${otherApp.body.id}/api-key`);

        const response = await client.request("GET", "/v1/subscribers?email=ravi@example.com", { apiKey: otherKey.body.apiKey });

        assert.deepEqual(response.body, { subscribers: [], nextCursor: null });
    });

    it("when the app grants access without a payment, the status check reports it as manual", async () => {
        const endsAt = new Date(Date.now() + 14 * 24 * 60 * 60 * 1000).toISOString();

        const grant = await client.request("POST", "/v1/subscribers/user_7/subscription", {
            apiKey,
            body: { planId, endsAt, note: "14 day trial" },
        });
        const status = await client.request("GET", "/v1/subscribers/user_7/subscription", { apiKey });

        assert.equal(grant.status, 200);
        assert.equal(status.body.subscription.status, "active");
        assert.equal(status.body.subscription.source, "manual");
        assert.equal(status.body.subscription.currentPeriodEnd, endsAt);
        assert.deepEqual(status.body.subscription.features, ["Unlimited links", "<b>Custom</b> domain"]);
        assert.ok(await hasQueuedEvent("subscription.granted", "user_7"));
    });

    it("when a grant is invalid, rejects a past end date and a plan of another app", async () => {
        const otherApp = await client.request("POST", "/dashboard/api/apps", { body: { name: "Other", domain: "other.example" } });
        const otherPlan = await client.request("POST", `/dashboard/api/apps/${otherApp.body.id}/plans`, {
            body: { name: "Other plan", amountMinor: 100, currency: "INR", billingInterval: "monthly" },
        });

        const pastEnd = await client.request("POST", "/v1/subscribers/user_7/subscription", {
            apiKey,
            body: { planId, endsAt: "2020-01-01T00:00:00.000Z" },
        });
        const foreignPlan = await client.request("POST", "/v1/subscribers/user_7/subscription", {
            apiKey,
            body: { planId: otherPlan.body.id, endsAt: new Date(Date.now() + 60_000).toISOString() },
        });

        assert.equal(pastEnd.status, 400);
        assert.equal(foreignPlan.status, 404);
    });

    it("when the app cancels a subscription, the status check reports cancelled", async () => {
        const cancel = await client.request("POST", "/v1/subscribers/user_7/subscription/cancel", { apiKey, body: {} });
        const status = await client.request("GET", "/v1/subscribers/user_7/subscription", { apiKey });

        assert.equal(cancel.status, 200);
        assert.equal(status.body.subscription.status, "cancelled");
        assert.ok(await hasQueuedEvent("subscription.cancelled", "user_7"));
    });

    it("when a full refund revokes a paid subscription, tells the app it was cancelled", async () => {
        assert.ok(await hasQueuedEvent("subscription.cancelled", "user_42"));
    });

    it("when the admin opens the subscribers list, shows users without a subscription too", async () => {
        const all = await client.request("GET", `/dashboard/api/subscribers?appId=${appId}`);
        const searched = await client.request("GET", "/dashboard/api/subscribers?search=user_7");

        const ravi = all.body.data.find((row: { externalId: string | null }) => row.externalId === "user_7");
        const meera = all.body.data.find((row: { externalId: string | null }) => row.externalId === "user_8");
        assert.equal(ravi.status, "cancelled");
        assert.equal(meera.status, "none");
        assert.equal(searched.body.total, 1);
    });

    it("when the admin grants access in the dashboard, records who did it in the history", async () => {
        const list = await client.request("GET", "/dashboard/api/subscribers?search=user_8");
        const subscriberId = list.body.data[0].subscriberId;
        const endsAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString();

        const grant = await client.request("POST", `/dashboard/api/subscribers/${subscriberId}/subscription`, {
            body: { planId, endsAt, note: "Partner account" },
        });
        const detail = await client.request("GET", `/dashboard/api/subscribers/${subscriberId}`);
        const payments = await client.request("GET", `/dashboard/api/subscribers/${subscriberId}/payments`);
        const changes = await client.request("GET", `/dashboard/api/subscribers/${subscriberId}/changes?page=1&limit=10`);

        assert.equal(grant.status, 200);
        assert.equal(detail.body.subscription.status, "active");
        assert.equal(detail.body.payments, undefined);
        assert.equal(payments.body.total, 1);
        assert.deepEqual([changes.body.page, changes.body.limit, changes.body.total, changes.body.totalPages], [1, 10, 1, 1]);
        assert.deepEqual(
            changes.body.data.map((change: { action: string; actorName: string | null; note: string | null }) => [
                change.action,
                change.actorName,
                change.note,
            ]),
            [["granted", "owner", "Partner account"]],
        );
    });

    it("when the admin edits a subscriber, keeps external IDs unique in the app", async () => {
        const list = await client.request("GET", "/dashboard/api/subscribers?search=user_8");
        const subscriberId = list.body.data[0].subscriberId;

        const renamed = await client.request("PATCH", `/dashboard/api/subscribers/${subscriberId}`, { body: { name: "Meera S" } });
        const clash = await client.request("PATCH", `/dashboard/api/subscribers/${subscriberId}`, { body: { externalId: "user_7" } });

        assert.equal(renamed.body.subscriber.name, "Meera S");
        assert.equal(clash.status, 409);
    });

    it("when the order repository pages by cursor, keeps microsecond order and never repeats an order", async () => {
        for (let index = 0; index < 4; index++) {
            await client.request("POST", "/v1/checkout", { apiKey, body: { planId, subscriber: { email: "orders@example.com", externalId: "orders_user" } } });
        }
        const [{ id: subscriberId }] = await dataSource.query(`SELECT id FROM subscribers WHERE external_id = 'orders_user'`);
        const repository = new TypeOrmBillingRepository(dataSource);

        const seenIds: string[] = [];
        let after = null;
        do {
            const page = await repository.listSubscriberOrders(subscriberId, { limit: 1, after });
            seenIds.push(...page.items.map((order) => order.id));
            after = page.nextCursor ? JSON.parse(Buffer.from(page.nextCursor, "base64url").toString()) : null;
        } while (after && seenIds.length < 10);

        const [{ total }] = await dataSource.query(`SELECT count(*)::int AS total FROM billing_orders WHERE subscriber_id = $1`, [subscriberId]);
        assert.equal(total, 4);
        assert.equal(seenIds.length, 4);
        assert.equal(new Set(seenIds).size, 4);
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
            body: { planId, subscriber: { email: "new@example.com" } },
        });

        assert.equal(checkout.status, 404);
    });

    it("when the entities are compared with the migrated schema, finds no drift", async () => {
        const pendingChanges = await dataSource.driver.createSchemaBuilder().log();

        assert.deepEqual(pendingChanges.upQueries.map((query) => query.query), []);
    });

    async function hasQueuedEvent(type: string, externalId: string): Promise<boolean> {
        const rows: unknown[] = await dataSource.query(
            `SELECT 1 FROM jobs
             WHERE type = 'deliver_app_webhook'
               AND payload->'event'->>'type' = $1
               AND payload->'event'->'data'->'subscriber'->>'externalId' = $2`,
            [type, externalId],
        );
        return rows.length > 0;
    }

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
