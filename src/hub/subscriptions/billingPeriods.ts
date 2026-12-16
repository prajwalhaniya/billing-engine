export const BILLING_INTERVALS = ["monthly", "yearly"] as const;
export type BillingInterval = (typeof BILLING_INTERVALS)[number];

export type EffectiveSubscriptionStatus = "active" | "expired" | "cancelled";

const MONTHS_PER_INTERVAL: Record<BillingInterval, number> = {
    monthly: 1,
    yearly: 12,
};

export interface CurrentPeriod {
    planId: string;
    status: "active" | "cancelled";
    currentPeriodStart: Date;
    currentPeriodEnd: Date;
}

export interface BillingPeriod {
    startsAt: Date;
    endsAt: Date;
}

export function addBillingInterval(start: Date, interval: BillingInterval): Date {
    return addCalendarMonths(start, MONTHS_PER_INTERVAL[interval]);
}

export function nextSubscriptionPeriod(
    current: CurrentPeriod | null,
    planId: string,
    interval: BillingInterval,
    paidAt: Date,
): BillingPeriod {
    const isRenewalOfRunningPeriod =
        current !== null &&
        current.status === "active" &&
        current.planId === planId &&
        current.currentPeriodEnd > paidAt;

    if (isRenewalOfRunningPeriod) {
        return {
            startsAt: current.currentPeriodStart,
            endsAt: addBillingInterval(current.currentPeriodEnd, interval),
        };
    }
    return { startsAt: paidAt, endsAt: addBillingInterval(paidAt, interval) };
}

export function effectiveSubscriptionStatus(
    status: "active" | "cancelled",
    currentPeriodEnd: Date,
    now: Date,
): EffectiveSubscriptionStatus {
    if (status === "cancelled") {
        return "cancelled";
    }
    return currentPeriodEnd > now ? "active" : "expired";
}

function addCalendarMonths(date: Date, months: number): Date {
    const shifted = new Date(date);
    shifted.setUTCDate(1);
    shifted.setUTCMonth(shifted.getUTCMonth() + months);
    shifted.setUTCDate(Math.min(date.getUTCDate(), daysInUtcMonth(shifted)));
    return shifted;
}

function daysInUtcMonth(date: Date): number {
    return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 0)).getUTCDate();
}
