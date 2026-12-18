import type { EntityManager } from "typeorm";
import type { BillingOrder } from "../../data-access/entities/billingOrderEntity.js";
import type { BillingHooks } from "../../domain/types.js";
import { enqueueAppEvent, type AppEventType } from "../appEvents.js";
import { SubscriberEntity } from "../entities/subscriberEntity.js";
import { enqueueJob } from "../jobs/jobQueue.js";
import { describeSubscriber } from "../subscribers/subscriberService.js";

export interface PaidAppOrder {
    orderId: string;
    appId: string;
    subscriberId: string;
    planId: string;
    paidAt: Date;
    eventDetails: Record<string, unknown>;
}

export interface PaymentOutcomeListener {
    onOrderPaid(transaction: EntityManager, order: PaidAppOrder): Promise<void>;
    onOrderFullyRefunded(transaction: EntityManager, orderId: string): Promise<void>;
}

type AppOrder = BillingOrder & { appId: string };

export function createPaymentHooks(listener: PaymentOutcomeListener): BillingHooks {
    return {
        async onPaymentSucceeded({ order, transaction }) {
            if (!isAppOrder(order)) {
                return;
            }
            await enqueueJob(transaction, "send_invoice_email", { orderId: order.id });
            await listener.onOrderPaid(transaction, {
                orderId: order.id,
                appId: order.appId,
                subscriberId: order.subscriberId,
                planId: order.planId,
                paidAt: order.paidAt ?? new Date(),
                eventDetails: describeOrder(order),
            });
        },

        async onPaymentFailed({ order, transaction }) {
            if (!isAppOrder(order)) {
                return;
            }
            await notifyApp(transaction, order, "payment.failed", {});
        },

        async onPaymentRefunded({ order, transaction, refundedAmountMinor }) {
            if (!isAppOrder(order)) {
                return;
            }
            const isFullRefund = order.status === "refunded";
            await notifyApp(transaction, order, "payment.refunded", { refundedAmountMinor, isFullRefund });
            if (isFullRefund) {
                await listener.onOrderFullyRefunded(transaction, order.id);
            }
        },
    };
}

function isAppOrder(order: BillingOrder): order is AppOrder {
    return order.appId !== null;
}

async function notifyApp(
    transaction: EntityManager,
    order: AppOrder,
    type: AppEventType,
    details: Record<string, unknown>,
): Promise<void> {
    const subscriber = await transaction.findOneByOrFail(SubscriberEntity, { id: order.subscriberId });
    await enqueueAppEvent(transaction, order.appId, type, {
        ...describeOrder(order),
        subscriber: describeSubscriber(subscriber),
        ...details,
    });
}

function describeOrder(order: AppOrder) {
    return {
        orderId: order.id,
        planId: order.planId,
        amountMinor: order.amountMinor,
        currency: order.currency,
        providerPaymentId: order.providerPaymentId,
    };
}
