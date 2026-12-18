import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
    addBillingInterval,
    effectiveSubscriptionStatus,
    nextSubscriptionPeriod,
    type CurrentPeriod,
} from "../../src/core/subscriptions/billingPeriods.js";

const utc = (isoDate: string) => new Date(`${isoDate}T10:00:00.000Z`);

describe("addBillingInterval", () => {
    it("when monthly from mid-month, lands on the same day next month", () => {
        assert.deepEqual(addBillingInterval(utc("2026-03-15"), "monthly"), utc("2026-04-15"));
    });

    it("when monthly from 31 January, clamps to the last day of February", () => {
        assert.deepEqual(addBillingInterval(utc("2026-01-31"), "monthly"), utc("2026-02-28"));
        assert.deepEqual(addBillingInterval(utc("2028-01-31"), "monthly"), utc("2028-02-29"));
    });

    it("when monthly from December, rolls into the next year", () => {
        assert.deepEqual(addBillingInterval(utc("2026-12-10"), "monthly"), utc("2027-01-10"));
    });

    it("when yearly from 29 February, clamps to 28 February next year", () => {
        assert.deepEqual(addBillingInterval(utc("2028-02-29"), "yearly"), utc("2029-02-28"));
    });
});

describe("nextSubscriptionPeriod", () => {
    const runningPro: CurrentPeriod = {
        planId: "pro",
        status: "active",
        currentPeriodStart: utc("2026-03-01"),
        currentPeriodEnd: utc("2026-04-01"),
    };

    it("when there is no subscription, starts at the payment date", () => {
        const period = nextSubscriptionPeriod(null, "pro", "monthly", utc("2026-03-10"));

        assert.deepEqual(period, { startsAt: utc("2026-03-10"), endsAt: utc("2026-04-10") });
    });

    it("when renewing the same plan early, adds the interval to the current end", () => {
        const period = nextSubscriptionPeriod(runningPro, "pro", "monthly", utc("2026-03-25"));

        assert.deepEqual(period, { startsAt: utc("2026-03-01"), endsAt: utc("2026-05-01") });
    });

    it("when switching to another plan, starts a fresh period at the payment date", () => {
        const period = nextSubscriptionPeriod(runningPro, "premium", "yearly", utc("2026-03-25"));

        assert.deepEqual(period, { startsAt: utc("2026-03-25"), endsAt: utc("2027-03-25") });
    });

    it("when the previous period already ended, starts a fresh period", () => {
        const period = nextSubscriptionPeriod(runningPro, "pro", "monthly", utc("2026-05-02"));

        assert.deepEqual(period.startsAt, utc("2026-05-02"));
    });

    it("when the subscription was cancelled, starts a fresh period", () => {
        const period = nextSubscriptionPeriod({ ...runningPro, status: "cancelled" }, "pro", "monthly", utc("2026-03-25"));

        assert.deepEqual(period.startsAt, utc("2026-03-25"));
    });
});

describe("effectiveSubscriptionStatus", () => {
    it("when active and the period has ended, reports expired", () => {
        assert.equal(effectiveSubscriptionStatus("active", utc("2026-03-01"), utc("2026-03-02")), "expired");
    });

    it("when active and inside the period, reports active", () => {
        assert.equal(effectiveSubscriptionStatus("active", utc("2026-03-05"), utc("2026-03-02")), "active");
    });

    it("when cancelled, reports cancelled even inside the period", () => {
        assert.equal(effectiveSubscriptionStatus("cancelled", utc("2026-03-05"), utc("2026-03-02")), "cancelled");
    });
});
