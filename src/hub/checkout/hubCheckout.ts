import type { DataSource } from "typeorm";
import { BillingOrder } from "../../data-access/entities.js";
import type { BillingService } from "../../domain/BillingService.js";
import type { CheckoutSession, OrderStatus } from "../../domain/types.js";
import { upsertCustomer, type CustomerDetails } from "../customers/customerService.js";
import { notFound } from "../errors.js";
import { findPurchasablePlan } from "../plans/planService.js";

export interface HubCheckoutRequest {
    appId: string;
    planId: string;
    customer: CustomerDetails;
}

export interface OrderStatusView {
    orderId: string;
    status: OrderStatus;
    planId: string;
    amountMinor: number;
    currency: string;
    paidAt: Date | null;
}

export async function startHubCheckout(
    dataSource: DataSource,
    billing: BillingService,
    { appId, planId, customer }: HubCheckoutRequest,
): Promise<CheckoutSession> {
    const plan = await findPurchasablePlan(dataSource, appId, planId);
    const hubCustomer = await upsertCustomer(dataSource, appId, customer);

    return await billing.createCheckout({
        planId: plan.id,
        customer: {
            id: hubCustomer.id,
            email: hubCustomer.email,
            name: hubCustomer.name ?? undefined,
            phone: hubCustomer.phone ?? undefined,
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
