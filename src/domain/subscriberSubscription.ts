import type { BillingOrder } from "../data-access/entities/billingOrderEntity.js";
import type { SubscriberSubscription } from "./types.js";

const MILLISECONDS_PER_DAY = 24 * 60 * 60 * 1000;

const NO_SUBSCRIPTION: SubscriberSubscription = {
    status: "none",
    planId: null,
    orderId: null,
    startsAt: null,
    expiresAt: null,
};

interface AccessPeriod {
    orderId: string;
    planId: string;
    startsAt: Date;
    endsAt: Date;
}

export function computeSubscriberSubscription(paidOrders: BillingOrder[], now: Date): SubscriberSubscription {
    const timedPeriods = stackTimedPeriods(paidOrders);
    const lastTimedPeriod = timedPeriods.at(-1);

    const currentPeriod = timedPeriods.find((period) => period.startsAt <= now && now < period.endsAt);
    if (currentPeriod && lastTimedPeriod) {
        return {
            status: "active",
            planId: currentPeriod.planId,
            orderId: currentPeriod.orderId,
            startsAt: currentPeriod.startsAt,
            expiresAt: lastTimedPeriod.endsAt,
        };
    }

    const lifetimeOrder = findLatestLifetimeOrder(paidOrders);
    if (lifetimeOrder) {
        return {
            status: "active",
            planId: lifetimeOrder.planId,
            orderId: lifetimeOrder.id,
            startsAt: lifetimeOrder.paidAt,
            expiresAt: null,
        };
    }

    if (lastTimedPeriod) {
        return {
            status: "expired",
            planId: lastTimedPeriod.planId,
            orderId: lastTimedPeriod.orderId,
            startsAt: lastTimedPeriod.startsAt,
            expiresAt: lastTimedPeriod.endsAt,
        };
    }

    return NO_SUBSCRIPTION;
}

function stackTimedPeriods(paidOrders: BillingOrder[]): AccessPeriod[] {
    const periods: AccessPeriod[] = [];

    for (const order of sortByPaidAt(paidOrders)) {
        if (order.accessDurationDays === null || order.paidAt === null) {
            continue;
        }
        const previousEnd = periods.at(-1)?.endsAt;
        const startsAt = previousEnd && previousEnd > order.paidAt ? previousEnd : order.paidAt;
        const endsAt = new Date(startsAt.getTime() + order.accessDurationDays * MILLISECONDS_PER_DAY);
        periods.push({ orderId: order.id, planId: order.planId, startsAt, endsAt });
    }

    return periods;
}

function findLatestLifetimeOrder(paidOrders: BillingOrder[]): BillingOrder | undefined {
    const lifetimeOrders = paidOrders.filter((order) => order.accessDurationDays === null && order.paidAt !== null);
    return sortByPaidAt(lifetimeOrders).at(-1);
}

function sortByPaidAt(orders: BillingOrder[]): BillingOrder[] {
    return [...orders].sort((first, second) => (first.paidAt?.getTime() ?? 0) - (second.paidAt?.getTime() ?? 0));
}
