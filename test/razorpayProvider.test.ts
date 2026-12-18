import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { describe, it } from "node:test";
import { RazorpayProvider } from "../src/providers/razorpay/RazorpayProvider.js";
import type { RazorpayClient, RazorpayCreateOrderParams } from "../src/providers/razorpay/razorpayClient.js";
import { readRazorpayConfigFromEnv } from "../src/providers/razorpay/razorpayConfig.js";

const config = { keyId: "rzp_test_key", keySecret: "key_secret", webhookSecret: "webhook_secret" };

function createProvider(client: Partial<RazorpayClient> = {}) {
    const stubClient: RazorpayClient = {
        createOrder: async () => ({ id: "order_rzp_1" }),
        capturePayment: async () => undefined,
        ...client,
    };
    return new RazorpayProvider(config, stubClient);
}

function signedWebhook(body: object, eventId = "evt_1") {
    const rawBody = Buffer.from(JSON.stringify(body));
    const signature = createHmac("sha256", config.webhookSecret).update(rawBody).digest("hex");
    return { rawBody, headers: { "x-razorpay-signature": signature, "x-razorpay-event-id": eventId } };
}

const orderPaidBody = {
    event: "order.paid",
    payload: {
        payment: { entity: { id: "pay_1", order_id: "order_rzp_1", amount: 1499, currency: "INR" } },
        order: { entity: { id: "order_rzp_1", amount: 1499 } },
    },
};

describe("RazorpayProvider.createOrder", () => {
    it("when Razorpay accepts the order, returns checkout params for the Razorpay checkout widget", async () => {
        const sentOrders: RazorpayCreateOrderParams[] = [];
        const provider = createProvider({
            createOrder: async (params) => {
                sentOrders.push(params);
                return { id: "order_rzp_1" };
            },
        });

        const providerOrder = await provider.createOrder({
            amountMinor: 1499,
            currency: "INR",
            receipt: "receipt_1",
            notes: { planId: "pro" },
            subscriber: { id: "user_1", email: "asha@example.com", name: "Asha" },
        });

        assert.deepEqual(sentOrders, [{ amount: 1499, currency: "INR", receipt: "receipt_1", notes: { planId: "pro" } }]);
        assert.deepEqual(providerOrder.checkoutParams, {
            key: "rzp_test_key",
            order_id: "order_rzp_1",
            amount: 1499,
            currency: "INR",
            prefill: { email: "asha@example.com", name: "Asha" },
        });
    });

    it("when Razorpay rejects the request, throws provider_request_failed keeping the original cause", async () => {
        const razorpayRejection = { statusCode: 400, error: { description: "bad amount" } };
        const provider = createProvider({ createOrder: async () => Promise.reject(razorpayRejection) });

        await assert.rejects(
            provider.createOrder({ amountMinor: 1, currency: "INR", receipt: "r", notes: {}, subscriber: { id: "u", email: "u@example.com" } }),
            (error: Error & { code?: string }) => error.code === "provider_request_failed" && error.cause === razorpayRejection,
        );
    });
});

describe("RazorpayProvider.verifyAndParseWebhook", () => {
    it("when order.paid is correctly signed, maps it to payment.succeeded", () => {
        const provider = createProvider();

        const event = provider.verifyAndParseWebhook(signedWebhook(orderPaidBody));

        assert.equal(event.type, "payment.succeeded");
        assert.equal(event.providerEventId, "evt_1");
        assert.equal(event.providerOrderId, "order_rzp_1");
        assert.equal(event.providerPaymentId, "pay_1");
        assert.equal(event.amountMinor, 1499);
        assert.deepEqual(event.payload, orderPaidBody);
    });

    it("when the body was tampered with after signing, throws invalid_webhook_signature", () => {
        const provider = createProvider();
        const webhook = signedWebhook(orderPaidBody);
        const tamperedBody = Buffer.from(webhook.rawBody.toString().replace("1499", "1"));

        assert.throws(() => provider.verifyAndParseWebhook({ ...webhook, rawBody: tamperedBody }), {
            code: "invalid_webhook_signature",
        });
    });

    it("when the signature header is missing, throws invalid_webhook_signature", () => {
        const provider = createProvider();
        const { rawBody } = signedWebhook(orderPaidBody);

        assert.throws(() => provider.verifyAndParseWebhook({ rawBody, headers: {} }), {
            code: "invalid_webhook_signature",
        });
    });

    it("when a refund is processed, reports the refund amount against the original order", () => {
        const provider = createProvider();
        const refundBody = {
            event: "refund.processed",
            payload: {
                refund: { entity: { id: "rfnd_1", payment_id: "pay_1", amount: 500, currency: "INR" } },
                payment: { entity: { id: "pay_1", order_id: "order_rzp_1", amount: 1499, currency: "INR" } },
            },
        };

        const event = provider.verifyAndParseWebhook(signedWebhook(refundBody));

        assert.equal(event.type, "payment.refunded");
        assert.equal(event.amountMinor, 500);
        assert.equal(event.providerOrderId, "order_rzp_1");
    });

    it("when the event is one billing does not act on, maps it to ignored", () => {
        const provider = createProvider();

        const event = provider.verifyAndParseWebhook(signedWebhook({ event: "settlement.processed", payload: {} }));

        assert.equal(event.type, "ignored");
    });
});

describe("readRazorpayConfigFromEnv", () => {
    it("when keys are missing, names every missing variable", () => {
        assert.throws(() => readRazorpayConfigFromEnv({ RAZORPAY_KEY_ID: "id" }), {
            message: "Missing Razorpay environment variables: RAZORPAY_KEY_SECRET, RAZORPAY_WEBHOOK_SECRET",
        });
    });
});
