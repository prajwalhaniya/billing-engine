import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { BillingOrder } from "../src/data-access/entities.js";
import { computeCustomerSubscription } from "../src/domain/customerSubscription.js";

const DAY = 24 * 60 * 60 * 1000;
const NOW = new Date("2026-12-16T00:00:00.000Z");

function daysFromNow(days: number): Date {
    return new Date(NOW.getTime() + days * DAY);
}

function paidOrder(id: string, planId: string, paidAt: Date, accessDurationDays: number | null): BillingOrder {
    return { id, planId, paidAt, accessDurationDays, status: "paid" } as BillingOrder;
}

describe("computeCustomerSubscription", () => {
    it("when there are no paid orders, reports none", () => {
        assert.equal(computeCustomerSubscription([], NOW).status, "none");
    });

    it("when a timed plan is still running, reports active until paidAt plus its duration", () => {
        const subscription = computeCustomerSubscription([paidOrder("o1", "pro", daysFromNow(-10), 30)], NOW);

        assert.equal(subscription.status, "active");
        assert.equal(subscription.planId, "pro");
        assert.deepEqual(subscription.expiresAt, daysFromNow(20));
    });

    it("when a timed plan has run out, reports expired with the date it ended", () => {
        const subscription = computeCustomerSubscription([paidOrder("o1", "pro", daysFromNow(-40), 30)], NOW);

        assert.equal(subscription.status, "expired");
        assert.deepEqual(subscription.expiresAt, daysFromNow(-10));
    });

    it("when the customer renews early, adds the new period to the end of the current one", () => {
        const subscription = computeCustomerSubscription(
            [paidOrder("o1", "pro", daysFromNow(-10), 30), paidOrder("o2", "pro", daysFromNow(-1), 30)],
            NOW,
        );

        assert.equal(subscription.orderId, "o1");
        assert.deepEqual(subscription.startsAt, daysFromNow(-10));
        assert.deepEqual(subscription.expiresAt, daysFromNow(50));
    });

    it("when the customer renews after expiry, starts the new period at the payment date", () => {
        const subscription = computeCustomerSubscription(
            [paidOrder("o1", "pro", daysFromNow(-100), 30), paidOrder("o2", "pro", daysFromNow(-5), 30)],
            NOW,
        );

        assert.equal(subscription.orderId, "o2");
        assert.deepEqual(subscription.expiresAt, daysFromNow(25));
    });

    it("when a plan has no duration, reports lifetime access with no expiry", () => {
        const subscription = computeCustomerSubscription([paidOrder("o1", "lifetime", daysFromNow(-400), null)], NOW);

        assert.equal(subscription.status, "active");
        assert.equal(subscription.expiresAt, null);
    });

    it("when a timed plan runs on top of lifetime access, reports the timed plan while it lasts", () => {
        const subscription = computeCustomerSubscription(
            [paidOrder("o1", "lifetime", daysFromNow(-400), null), paidOrder("o2", "premium", daysFromNow(-1), 30)],
            NOW,
        );

        assert.equal(subscription.planId, "premium");
    });
});
