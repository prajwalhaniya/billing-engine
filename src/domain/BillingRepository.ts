import type { EntityManager } from "typeorm";
import type { BillingEvent, BillingOrder } from "../data-access/entities.js";
import type { ProviderWebhookEvent } from "../providers/PaymentProvider.js";

export type NewBillingOrder = Pick<
    BillingOrder,
    | "id"
    | "appId"
    | "provider"
    | "providerOrderId"
    | "customerId"
    | "customerEmail"
    | "customerName"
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
    findCustomerOrder(orderId: string, customerId: string): Promise<BillingOrder | null>;
    listCustomerOrders(customerId: string, limit: number): Promise<BillingOrder[]>;
    findPaidCustomerOrders(customerId: string): Promise<BillingOrder[]>;
    findPaidOrdersByEmail(email: string): Promise<BillingOrder[]>;
    recordEvent(provider: string, event: ProviderWebhookEvent): Promise<BillingEvent>;
    markEventProcessed(eventId: string, failureReason: string | null): Promise<void>;
    withLockedOrder<T>(
        provider: string,
        providerOrderId: string,
        work: (locked: LockedOrder) => Promise<T>,
    ): Promise<T>;
}
