import { randomUUID } from "node:crypto";
import type { EntityManager } from "typeorm";
import type { BillingOrder } from "../data-access/entities.js";
import type { BillingHooks } from "../domain/types.js";
import { HubCustomer } from "./entities.js";
import { enqueueJob } from "./jobs/jobQueue.js";
import { activateSubscriptionForOrder, cancelSubscriptionForRefundedOrder } from "./subscriptions/subscriptionService.js";

export type AppEventType = "subscription.activated" | "payment.failed" | "payment.refunded";

export interface AppEvent {
    id: string;
    type: AppEventType;
    createdAt: string;
    data: Record<string, unknown>;
}

export interface AppWebhookJobPayload {
    appId: string;
    event: AppEvent;
}

type HubOrder = BillingOrder & { appId: string };

export function createHubBillingHooks(): BillingHooks {
    return {
        async onPaymentSucceeded({ order, transaction }) {
            if (!isHubOrder(order)) {
                return;
            }
            const { subscription, plan, customer } = await activateSubscriptionForOrder(transaction, order);

            await enqueueJob(transaction, "send_invoice_email", { orderId: order.id });
            await enqueueAppEvent(transaction, order.appId, "subscription.activated", {
                ...describeOrder(order),
                customer: describeCustomer(customer),
                plan: { id: plan.id, name: plan.name, billingInterval: plan.billingInterval },
                subscription: {
                    status: subscription.status,
                    currentPeriodStart: subscription.currentPeriodStart.toISOString(),
                    currentPeriodEnd: subscription.currentPeriodEnd.toISOString(),
                },
            });
        },

        async onPaymentFailed({ order, transaction }) {
            if (!isHubOrder(order)) {
                return;
            }
            const customer = await transaction.findOneByOrFail(HubCustomer, { id: order.customerId });
            await enqueueAppEvent(transaction, order.appId, "payment.failed", {
                ...describeOrder(order),
                customer: describeCustomer(customer),
            });
        },

        async onPaymentRefunded({ order, transaction, refundedAmountMinor }) {
            if (!isHubOrder(order)) {
                return;
            }
            const isFullRefund = order.status === "refunded";
            if (isFullRefund) {
                await cancelSubscriptionForRefundedOrder(transaction, order);
            }
            const customer = await transaction.findOneByOrFail(HubCustomer, { id: order.customerId });
            await enqueueAppEvent(transaction, order.appId, "payment.refunded", {
                ...describeOrder(order),
                customer: describeCustomer(customer),
                refundedAmountMinor,
                isFullRefund,
            });
        },
    };
}

function isHubOrder(order: BillingOrder): order is HubOrder {
    return order.appId !== null;
}

async function enqueueAppEvent(
    transaction: EntityManager,
    appId: string,
    type: AppEventType,
    data: Record<string, unknown>,
): Promise<void> {
    const event: AppEvent = { id: `evt_${randomUUID()}`, type, createdAt: new Date().toISOString(), data };
    const payload: AppWebhookJobPayload = { appId, event };
    await enqueueJob(transaction, "deliver_app_webhook", payload);
}

function describeOrder(order: HubOrder) {
    return {
        orderId: order.id,
        planId: order.planId,
        amountMinor: order.amountMinor,
        currency: order.currency,
        providerPaymentId: order.providerPaymentId,
    };
}

function describeCustomer(customer: HubCustomer) {
    return { id: customer.id, email: customer.email, name: customer.name, externalId: customer.externalId };
}
