import type { DataSource, EntityManager } from "typeorm";
import type { BillingOrder } from "../../data-access/entities.js";
import { HubCustomer, HubPlan, HubSubscription } from "../entities.js";
import { normalizeEmail } from "../customers/customerService.js";
import { effectiveSubscriptionStatus, nextSubscriptionPeriod, type EffectiveSubscriptionStatus } from "./billingPeriods.js";

export interface SubscriptionActivation {
    subscription: HubSubscription;
    plan: HubPlan;
    customer: HubCustomer;
}

export interface SubscriptionView {
    status: EffectiveSubscriptionStatus;
    planId: string;
    planName: string;
    currentPeriodStart: Date;
    currentPeriodEnd: Date;
}

export type CustomerLookup = { email: string } | { externalId: string };

export async function activateSubscriptionForOrder(
    transaction: EntityManager,
    order: BillingOrder & { appId: string },
): Promise<SubscriptionActivation> {
    const plan = await transaction.findOneByOrFail(HubPlan, { id: order.planId });
    const customer = await transaction.findOneByOrFail(HubCustomer, { id: order.customerId });
    const existing = await transaction.findOne(HubSubscription, {
        where: { customerId: customer.id },
        lock: { mode: "pessimistic_write" },
    });

    const paidAt = order.paidAt ?? new Date();
    const period = nextSubscriptionPeriod(existing, plan.id, plan.billingInterval, paidAt);
    const subscription = existing ?? transaction.create(HubSubscription, { appId: order.appId, customerId: customer.id });
    Object.assign(subscription, {
        planId: plan.id,
        status: "active",
        currentPeriodStart: period.startsAt,
        currentPeriodEnd: period.endsAt,
        lastOrderId: order.id,
    });

    return { subscription: await transaction.save(subscription), plan, customer };
}

export async function cancelSubscriptionForRefundedOrder(transaction: EntityManager, order: BillingOrder): Promise<void> {
    await transaction.update(HubSubscription, { lastOrderId: order.id, status: "active" }, { status: "cancelled" });
}

export async function findCustomerSubscription(
    dataSource: DataSource,
    appId: string,
    lookup: CustomerLookup,
    now = new Date(),
): Promise<SubscriptionView | null> {
    const customerFilter = "email" in lookup ? { email: normalizeEmail(lookup.email) } : { externalId: lookup.externalId };
    const subscription = await dataSource.getRepository(HubSubscription).findOne({
        where: { appId, customer: customerFilter },
        relations: { plan: true },
        order: { updatedAt: "DESC" },
    });
    if (!subscription?.plan) {
        return null;
    }

    return {
        status: effectiveSubscriptionStatus(subscription.status, subscription.currentPeriodEnd, now),
        planId: subscription.planId,
        planName: subscription.plan.name,
        currentPeriodStart: subscription.currentPeriodStart,
        currentPeriodEnd: subscription.currentPeriodEnd,
    };
}
