import assert from "node:assert/strict";
import type { AddressInfo } from "node:net";
import { after, before, describe, it } from "node:test";
import express from "express";
import type { Server } from "node:http";
import { createCheckoutRouter } from "../src/entry-points/http/checkoutRouter.js";
import { createWebhookRouter } from "../src/entry-points/http/webhookRouter.js";
import { buildWebhookEvent, createTestBillingService, silentLogger } from "./fakes.js";

async function startServer(app: express.Express): Promise<{ server: Server; baseUrl: string }> {
    return await new Promise((resolve) => {
        const server = app.listen(0, () => {
            const { port } = server.address() as AddressInfo;
            resolve({ server, baseUrl: `http://127.0.0.1:${port}` });
        });
    });
}

describe("webhook router", () => {
    const { service, provider } = createTestBillingService();
    let server: Server;
    let baseUrl: string;

    before(async () => {
        const app = express();
        app.use("/webhooks", createWebhookRouter(service, silentLogger));
        ({ server, baseUrl } = await startServer(app));
    });
    after(() => server.close());

    it("when the provider is unknown, responds 404 unknown_provider", async () => {
        const response = await fetch(`${baseUrl}/webhooks/stripe`, { method: "POST", body: "{}" });

        assert.equal(response.status, 404);
        assert.equal((await response.json()).error.code, "unknown_provider");
    });

    it("when the signature is rejected, responds 400 so the provider can alert", async () => {
        provider.nextWebhookEvent = null;

        const response = await fetch(`${baseUrl}/webhooks/fakepay`, { method: "POST", body: "{}" });

        assert.equal(response.status, 400);
        assert.equal((await response.json()).error.code, "invalid_webhook_signature");
    });

    it("when an ignored event arrives, acknowledges it with 200", async () => {
        provider.nextWebhookEvent = buildWebhookEvent({ type: "ignored" });

        const response = await fetch(`${baseUrl}/webhooks/fakepay`, {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: "{}",
        });

        assert.equal(response.status, 200);
        assert.equal((await response.json()).status, "processed");
    });
});

describe("webhook router behind express.json()", () => {
    it("when the host already parsed the body without keeping it raw, responds 500 raw_body_unavailable", async () => {
        const { service } = createTestBillingService();
        const app = express();
        app.use(express.json());
        app.use("/webhooks", createWebhookRouter(service, silentLogger));
        const { server, baseUrl } = await startServer(app);

        const response = await fetch(`${baseUrl}/webhooks/fakepay`, {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: "{}",
        });
        server.close();

        assert.equal(response.status, 500);
        assert.equal((await response.json()).error.code, "raw_body_unavailable");
    });
});

function subscriberFromHeaders(request: express.Request) {
    const id = request.header("x-user-id");
    if (!id) {
        return undefined;
    }
    return { id, email: request.header("x-user-email") ?? `${id}@example.com`, name: request.header("x-user-name") };
}

function userHeaders(userId?: string, email?: string): Record<string, string> {
    return {
        ...(userId ? { "x-user-id": userId } : {}),
        ...(email !== undefined ? { "x-user-email": email } : {}),
    };
}

describe("checkout router", () => {
    const { service, repository, provider } = createTestBillingService();
    let server: Server;
    let baseUrl: string;

    before(async () => {
        const app = express();
        app.use("/billing", createCheckoutRouter(service, subscriberFromHeaders, silentLogger));
        ({ server, baseUrl } = await startServer(app));
    });
    after(() => server.close());

    function postOrder(body: object, userId?: string, email?: string) {
        return fetch(`${baseUrl}/billing/orders`, {
            method: "POST",
            headers: { "content-type": "application/json", ...userHeaders(userId, email) },
            body: JSON.stringify(body),
        });
    }

    it("stores the session email on the order and ignores an email sent in the body", async () => {
        const response = await postOrder({ planId: "pro", email: "attacker@example.com" }, "user_9", " Asha@Example.COM ");

        const checkout = await response.json();
        const storedOrder = repository.orders.find((order) => order.id === checkout.orderId);
        assert.equal(storedOrder?.subscriberEmail, "asha@example.com");
        assert.equal(storedOrder?.accessDurationDays, 30);
        assert.equal(provider.createdOrders.at(-1)?.subscriber.email, "asha@example.com");
    });

    it("when the signed-in subscriber has no valid email, responds 422 subscriber_email_required", async () => {
        const response = await postOrder({ planId: "pro" }, "user_1", "not-an-email");

        assert.equal(response.status, 422);
        assert.equal((await response.json()).error.code, "subscriber_email_required");
    });

    it("when a signed-in subscriber picks a plan, responds 201 with the checkout session", async () => {
        const response = await postOrder({ planId: "pro" }, "user_1");

        assert.equal(response.status, 201);
        const checkout = await response.json();
        assert.equal(checkout.amountMinor, 1499);
        assert.equal(checkout.provider, "fakepay");
    });

    it("when the subscriber is not signed in, responds 401", async () => {
        const response = await postOrder({ planId: "pro" });

        assert.equal(response.status, 401);
    });

    it("when planId is missing, responds 400 invalid_request", async () => {
        const response = await postOrder({}, "user_1");

        assert.equal(response.status, 400);
        assert.equal((await response.json()).error.code, "invalid_request");
    });

    it("when another subscriber asks for the order, responds 404", async () => {
        const checkout = await (await postOrder({ planId: "pro" }, "user_1")).json();

        const response = await fetch(`${baseUrl}/billing/orders/${checkout.orderId}`, {
            headers: { "x-user-id": "user_2" },
        });

        assert.equal(response.status, 404);
    });

    it("when the owner asks for the order, returns its status", async () => {
        const checkout = await (await postOrder({ planId: "pro" }, "user_1")).json();

        const response = await fetch(`${baseUrl}/billing/orders/${checkout.orderId}`, {
            headers: { "x-user-id": "user_1" },
        });

        assert.equal(response.status, 200);
        assert.equal((await response.json()).status, "created");
    });
});

describe("current subscriber endpoints", () => {
    const { service, repository } = createTestBillingService();
    let server: Server;
    let baseUrl: string;

    before(async () => {
        const app = express();
        app.use("/billing", createCheckoutRouter(service, subscriberFromHeaders, silentLogger));
        ({ server, baseUrl } = await startServer(app));
    });
    after(() => server.close());

    async function payForPlan(subscriberId: string, planId: string, paidAt: Date) {
        await service.createCheckout({ subscriber: { id: subscriberId, email: `${subscriberId}@example.com` }, planId });
        const order = repository.orders.at(-1)!;
        order.status = "paid";
        order.paidAt = paidAt;
        return order;
    }

    it("when the subscriber is not signed in, responds 401", async () => {
        const response = await fetch(`${baseUrl}/billing/me`);

        assert.equal(response.status, 401);
    });

    it("when the subscriber never paid, returns their profile with no subscription", async () => {
        const response = await fetch(`${baseUrl}/billing/me`, { headers: userHeaders("new_user", "New@Example.com") });

        assert.equal(response.status, 200);
        assert.deepEqual(await response.json(), {
            subscriber: { id: "new_user", email: "new@example.com" },
            subscription: {
                status: "none",
                planId: null,
                orderId: null,
                startsAt: null,
                expiresAt: null,
                isLifetime: false,
            },
        });
    });

    it("when the subscriber paid for a 30-day plan, returns the plan and the expiry date", async () => {
        const paidAt = new Date(Date.now() - 24 * 60 * 60 * 1000);
        const order = await payForPlan("payer", "pro", paidAt);

        const { subscription } = await (await fetch(`${baseUrl}/billing/me`, { headers: userHeaders("payer") })).json();

        assert.equal(subscription.status, "active");
        assert.equal(subscription.planId, "pro");
        assert.equal(subscription.orderId, order.id);
        assert.equal(subscription.expiresAt, new Date(paidAt.getTime() + 30 * 24 * 60 * 60 * 1000).toISOString());
    });

    it("lists only the signed-in subscriber's orders, newest first", async () => {
        await payForPlan("lister", "pro", new Date());
        await service.createCheckout({ subscriber: { id: "someone_else", email: "x@example.com" }, planId: "pro" });

        const { orders } = await (await fetch(`${baseUrl}/billing/me/orders`, { headers: userHeaders("lister") })).json();

        assert.equal(orders.length, 1);
        assert.equal(orders[0].status, "paid");
        assert.equal(orders[0].accessDurationDays, 30);
    });

    it("pages through the subscriber's orders with a cursor", async () => {
        for (let index = 0; index < 3; index++) {
            await service.createCheckout({ subscriber: { id: "pager", email: "pager@example.com" }, planId: "pro" });
        }

        const first = await (await fetch(`${baseUrl}/billing/me/orders?limit=2`, { headers: userHeaders("pager") })).json();
        const second = await (
            await fetch(`${baseUrl}/billing/me/orders?limit=2&cursor=${encodeURIComponent(first.nextCursor)}`, { headers: userHeaders("pager") })
        ).json();

        assert.equal(first.orders.length, 2);
        assert.equal(second.orders.length, 1);
        assert.equal(second.nextCursor, null);
        const allIds = [...first.orders, ...second.orders].map((order: { orderId: string }) => order.orderId);
        assert.equal(new Set(allIds).size, 3);
    });

    it("when the cursor is not valid, responds 400", async () => {
        const response = await fetch(`${baseUrl}/billing/me/orders?cursor=garbage`, { headers: userHeaders("pager") });

        assert.equal(response.status, 400);
    });
});
