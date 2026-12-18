import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { PaymentHookContext } from "../src/domain/types.js";
import { buildSubscriber, buildWebhookEvent, createTestBillingService } from "./fakes.js";

const NO_HEADERS = {};
const EMPTY_BODY = Buffer.from("{}");

describe("BillingService.createCheckout", () => {
    it("when the plan exists, charges the plan amount and stores a created order", async () => {
        const { service, provider, repository } = createTestBillingService();

        const checkout = await service.createCheckout({ subscriber: buildSubscriber({ id: "user_1" }), planId: "pro" });

        assert.equal(provider.createdOrders[0].amountMinor, 1499);
        assert.equal(provider.createdOrders[0].receipt, checkout.orderId);
        assert.equal(repository.orders[0].status, "created");
        assert.deepEqual(checkout.checkoutParams, { orderId: "order_1" });
    });

    it("when the plan is unknown, throws unknown_plan without calling the provider", async () => {
        const { service, provider } = createTestBillingService();

        await assert.rejects(service.createCheckout({ subscriber: buildSubscriber({ id: "user_1" }), planId: "gold" }), {
            code: "unknown_plan",
        });
        assert.equal(provider.createdOrders.length, 0);
    });

    it("when the provider name is not configured, throws unknown_provider", async () => {
        const { service } = createTestBillingService();

        await assert.rejects(
            service.createCheckout({ subscriber: buildSubscriber({ id: "user_1" }), planId: "pro", providerName: "stripe" }),
            { code: "unknown_provider" },
        );
    });
});

describe("BillingService.handleWebhook", () => {
    it("when a payment succeeds, marks the order paid and runs the success hook once", async () => {
        const succeededOrders: PaymentHookContext[] = [];
        const { service, provider, repository } = createTestBillingService({
            hooks: { onPaymentSucceeded: async (context) => void succeededOrders.push(context) },
        });
        await service.createCheckout({ subscriber: buildSubscriber({ id: "user_1" }), planId: "pro" });
        provider.nextWebhookEvent = buildWebhookEvent({ type: "payment.succeeded" });

        const outcome = await service.handleWebhook({ providerName: "fakepay", rawBody: EMPTY_BODY, headers: NO_HEADERS });

        assert.deepEqual(outcome, { status: "processed", eventType: "payment.succeeded" });
        assert.equal(repository.orders[0].status, "paid");
        assert.equal(repository.orders[0].providerPaymentId, "pay_1");
        assert.equal(succeededOrders.length, 1);
    });

    it("when the same event is delivered twice, reports a duplicate and does not rerun hooks", async () => {
        let successHookCalls = 0;
        const { service, provider } = createTestBillingService({
            hooks: { onPaymentSucceeded: async () => void successHookCalls++ },
        });
        await service.createCheckout({ subscriber: buildSubscriber({ id: "user_1" }), planId: "pro" });
        provider.nextWebhookEvent = buildWebhookEvent({ providerEventId: "evt_1" });

        await service.handleWebhook({ providerName: "fakepay", rawBody: EMPTY_BODY, headers: NO_HEADERS });
        const secondOutcome = await service.handleWebhook({
            providerName: "fakepay",
            rawBody: EMPTY_BODY,
            headers: NO_HEADERS,
        });

        assert.equal(secondOutcome.status, "duplicate");
        assert.equal(successHookCalls, 1);
    });

    it("when order.paid and payment.captured both arrive, grants access only once", async () => {
        let successHookCalls = 0;
        const { service, provider } = createTestBillingService({
            hooks: { onPaymentSucceeded: async () => void successHookCalls++ },
        });
        await service.createCheckout({ subscriber: buildSubscriber({ id: "user_1" }), planId: "pro" });

        provider.nextWebhookEvent = buildWebhookEvent({ providerEventName: "payment.captured" });
        await service.handleWebhook({ providerName: "fakepay", rawBody: EMPTY_BODY, headers: NO_HEADERS });
        provider.nextWebhookEvent = buildWebhookEvent({ providerEventName: "order.paid" });
        await service.handleWebhook({ providerName: "fakepay", rawBody: EMPTY_BODY, headers: NO_HEADERS });

        assert.equal(successHookCalls, 1);
    });

    it("when the paid amount differs from the plan, leaves the order unpaid and records the reason", async () => {
        const { service, provider, repository } = createTestBillingService();
        await service.createCheckout({ subscriber: buildSubscriber({ id: "user_1" }), planId: "pro" });
        provider.nextWebhookEvent = buildWebhookEvent({ amountMinor: 100 });

        const outcome = await service.handleWebhook({ providerName: "fakepay", rawBody: EMPTY_BODY, headers: NO_HEADERS });

        assert.equal(outcome.status, "skipped");
        assert.equal(repository.orders[0].status, "created");
        assert.match(repository.events[0].failureReason ?? "", /expects 1499 INR but was paid 100 INR/);
    });

    it("when the event belongs to an unknown order, skips it instead of failing the webhook", async () => {
        const { service, provider } = createTestBillingService();
        provider.nextWebhookEvent = buildWebhookEvent({ providerOrderId: "order_from_elsewhere" });

        const outcome = await service.handleWebhook({ providerName: "fakepay", rawBody: EMPTY_BODY, headers: NO_HEADERS });

        assert.equal(outcome.status, "skipped");
    });

    it("when a failed payment is retried successfully, ends in paid", async () => {
        const { service, provider, repository } = createTestBillingService();
        await service.createCheckout({ subscriber: buildSubscriber({ id: "user_1" }), planId: "pro" });

        provider.nextWebhookEvent = buildWebhookEvent({ type: "payment.failed", providerPaymentId: "pay_failed" });
        await service.handleWebhook({ providerName: "fakepay", rawBody: EMPTY_BODY, headers: NO_HEADERS });
        assert.equal(repository.orders[0].status, "failed");

        provider.nextWebhookEvent = buildWebhookEvent({ type: "payment.succeeded", providerPaymentId: "pay_ok" });
        await service.handleWebhook({ providerName: "fakepay", rawBody: EMPTY_BODY, headers: NO_HEADERS });
        assert.equal(repository.orders[0].status, "paid");
        assert.equal(repository.orders[0].providerPaymentId, "pay_ok");
    });

    it("when a paid order is fully refunded, marks it refunded and passes the refunded amount", async () => {
        const refundedAmounts: number[] = [];
        const { service, provider, repository } = createTestBillingService({
            hooks: { onPaymentRefunded: async ({ refundedAmountMinor }) => void refundedAmounts.push(refundedAmountMinor) },
        });
        await service.createCheckout({ subscriber: buildSubscriber({ id: "user_1" }), planId: "pro" });
        provider.nextWebhookEvent = buildWebhookEvent({ type: "payment.succeeded" });
        await service.handleWebhook({ providerName: "fakepay", rawBody: EMPTY_BODY, headers: NO_HEADERS });

        provider.nextWebhookEvent = buildWebhookEvent({ type: "payment.refunded", providerEventName: "refund.processed" });
        await service.handleWebhook({ providerName: "fakepay", rawBody: EMPTY_BODY, headers: NO_HEADERS });

        assert.equal(repository.orders[0].status, "refunded");
        assert.deepEqual(refundedAmounts, [1499]);
    });

    it("when capture is enabled and a payment is authorized, captures the authorized amount", async () => {
        const { service, provider } = createTestBillingService({ captureAuthorizedPayments: true });
        provider.nextWebhookEvent = buildWebhookEvent({ type: "payment.authorized" });

        await service.handleWebhook({ providerName: "fakepay", rawBody: EMPTY_BODY, headers: NO_HEADERS });

        assert.deepEqual(provider.capturedPayments, [
            { providerPaymentId: "pay_1", amountMinor: 1499, currency: "INR" },
        ]);
    });

    it("when capture is disabled and a payment is authorized, leaves capture to the provider", async () => {
        const { service, provider } = createTestBillingService();
        provider.nextWebhookEvent = buildWebhookEvent({ type: "payment.authorized" });

        await service.handleWebhook({ providerName: "fakepay", rawBody: EMPTY_BODY, headers: NO_HEADERS });

        assert.equal(provider.capturedPayments.length, 0);
    });
});

describe("BillingService.getSubscriptionsByEmail", () => {
    async function payAs(service: ReturnType<typeof createTestBillingService>["service"], subscriberId: string, email: string) {
        await service.createCheckout({ subscriber: buildSubscriber({ id: subscriberId, email }), planId: "pro" });
    }

    function markAllPaid(repository: ReturnType<typeof createTestBillingService>["repository"]) {
        for (const order of repository.orders) {
            order.status = "paid";
            order.paidAt = new Date();
        }
    }

    it("when the email has a paid order, reports an active subscription for that subscriber", async () => {
        const { service, repository } = createTestBillingService();
        await payAs(service, "user_1", "asha@example.com");
        markAllPaid(repository);

        const matches = await service.getSubscriptionsByEmail("  Asha@Example.com ");

        assert.equal(matches.length, 1);
        assert.equal(matches[0].subscriberId, "user_1");
        assert.equal(matches[0].subscription.status, "active");
    });

    it("when the email has only unpaid orders, returns no matches", async () => {
        const { service } = createTestBillingService();
        await payAs(service, "user_1", "asha@example.com");

        assert.deepEqual(await service.getSubscriptionsByEmail("asha@example.com"), []);
    });

    it("when two subscriber IDs paid with the same email, returns one match for each", async () => {
        const { service, repository } = createTestBillingService();
        await payAs(service, "user_1", "shared@example.com");
        await payAs(service, "user_2", "shared@example.com");
        markAllPaid(repository);

        const matches = await service.getSubscriptionsByEmail("shared@example.com");

        assert.deepEqual(matches.map((match) => match.subscriberId).sort(), ["user_1", "user_2"]);
    });
});
