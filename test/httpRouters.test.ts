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

describe("checkout router", () => {
    const { service } = createTestBillingService();
    let server: Server;
    let baseUrl: string;

    before(async () => {
        const app = express();
        app.use("/billing", createCheckoutRouter(service, (request) => request.header("x-user-id"), silentLogger));
        ({ server, baseUrl } = await startServer(app));
    });
    after(() => server.close());

    function postOrder(body: object, userId?: string) {
        return fetch(`${baseUrl}/billing/orders`, {
            method: "POST",
            headers: { "content-type": "application/json", ...(userId ? { "x-user-id": userId } : {}) },
            body: JSON.stringify(body),
        });
    }

    it("when a signed-in customer picks a plan, responds 201 with the checkout session", async () => {
        const response = await postOrder({ planId: "pro" }, "user_1");

        assert.equal(response.status, 201);
        const checkout = await response.json();
        assert.equal(checkout.amountMinor, 1499);
        assert.equal(checkout.provider, "fakepay");
    });

    it("when the customer is not signed in, responds 401", async () => {
        const response = await postOrder({ planId: "pro" });

        assert.equal(response.status, 401);
    });

    it("when planId is missing, responds 400 invalid_request", async () => {
        const response = await postOrder({}, "user_1");

        assert.equal(response.status, 400);
        assert.equal((await response.json()).error.code, "invalid_request");
    });

    it("when another customer asks for the order, responds 404", async () => {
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
