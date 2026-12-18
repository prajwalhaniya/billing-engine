import type { EntityManager } from "typeorm";
import type { BillingEvent } from "../data-access/entities/billingEventEntity.js";
import type { BillingOrder } from "../data-access/entities/billingOrderEntity.js";
import type { CursorPage, CursorPageRequest } from "./pagination.js";
import type { ProviderWebhookEvent } from "../providers/PaymentProvider.js";

export type NewBillingOrder = Pick<
    BillingOrder,
    | "id"
    | "appId"
    | "provider"
    | "providerOrderId"
    | "subscriberId"
    | "subscriberEmail"
    | "subscriberName"
    | "planId"
    | "accessDurationDays"
    | "amountMinor"
    | "currency"
>;

export interface LockedOrder {
    order: BillingOrder;
    transaction: EntityManager;
    save(): Promise<void>;
}

export interface BillingRepository {
    createOrder(newOrder: NewBillingOrder): Promise<BillingOrder>;
    findSubscriberOrder(orderId: string, subscriberId: string): Promise<BillingOrder | null>;
    listSubscriberOrders(subscriberId: string, page: CursorPageRequest): Promise<CursorPage<BillingOrder>>;
    findPaidSubscriberOrders(subscriberId: string): Promise<BillingOrder[]>;
    findPaidOrdersByEmail(email: string): Promise<BillingOrder[]>;
    recordEvent(provider: string, event: ProviderWebhookEvent): Promise<BillingEvent>;
    markEventProcessed(eventId: string, failureReason: string | null): Promise<void>;
    withLockedOrder<T>(
        provider: string,
        providerOrderId: string,
        work: (locked: LockedOrder) => Promise<T>,
    ): Promise<T>;
}
