import type { DataSource } from "typeorm";
import { BillingOrder } from "../../data-access/entities/billingOrderEntity.js";
import type { BillingService } from "../../domain/BillingService.js";
import type { CheckoutSession, OrderStatus } from "../../domain/types.js";
import { notFound } from "../errors.js";
import { findPurchasablePlan } from "../plans/planService.js";
import { resolveCheckoutSubscriber, type CheckoutSubscriberDetails } from "../subscribers/subscriberService.js";

export interface AppCheckoutRequest {
    appId: string;
    planId: string;
    subscriber: CheckoutSubscriberDetails;
}

export interface OrderStatusView {
    orderId: string;
    status: OrderStatus;
    planId: string;
    amountMinor: number;
    currency: string;
    paidAt: Date | null;
}

export async function startAppCheckout(
    dataSource: DataSource,
    billing: BillingService,
    { appId, planId, subscriber: subscriberDetails }: AppCheckoutRequest,
): Promise<CheckoutSession> {
    const plan = await findPurchasablePlan(dataSource, appId, planId);
    const subscriber = await resolveCheckoutSubscriber(dataSource, appId, subscriberDetails);

    return await billing.createCheckout({
        planId: plan.id,
        subscriber: {
            id: subscriber.id,
            email: subscriber.email,
            name: subscriber.name ?? undefined,
            phone: subscriber.phone ?? undefined,
        },
    });
}

export async function findAppOrder(dataSource: DataSource, appId: string, orderId: string): Promise<OrderStatusView> {
    const order = await dataSource.getRepository(BillingOrder).findOneBy({ id: orderId, appId });
    if (!order) {
        throw notFound(`Order ${orderId}`);
    }
    return {
        orderId: order.id,
        status: order.status,
        planId: order.planId,
        amountMinor: order.amountMinor,
        currency: order.currency,
        paidAt: order.paidAt,
    };
}

export async function findOrderStatus(dataSource: DataSource, orderId: string): Promise<OrderStatus> {
    const order = await dataSource.getRepository(BillingOrder).findOne({ select: { status: true }, where: { id: orderId } });
    if (!order) {
        throw notFound(`Order ${orderId}`);
    }
    return order.status;
}
