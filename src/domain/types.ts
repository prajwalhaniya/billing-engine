import type { EntityManager } from "typeorm";
import type { BillingOrder } from "../data-access/entities/billingOrderEntity.js";

export type OrderStatus = "created" | "paid" | "failed" | "refunded";

export type BillingEventType =
    | "payment.authorized"
    | "payment.succeeded"
    | "payment.failed"
    | "payment.refunded"
    | "ignored";

export interface Plan {
    appId?: string;
    amountMinor: number;
    currency: string;
    description?: string;
    durationDays?: number;
}

export type PlanCatalog = Record<string, Plan>;

export interface PlanSource {
    findPlan(planId: string): Promise<Plan | undefined>;
    listPlans(): Promise<PlanCatalog>;
}

export interface BillingSubscriber {
    id: string;
    email: string;
    name?: string;
    phone?: string;
}

export interface CheckoutRequest {
    subscriber: BillingSubscriber;
    planId: string;
    providerName?: string;
}

export interface CheckoutSession {
    orderId: string;
    provider: string;
    planId: string;
    amountMinor: number;
    currency: string;
    checkoutParams: Record<string, unknown>;
}

export type SubscriptionStatus = "active" | "expired" | "none";

export interface SubscriberSubscription {
    status: SubscriptionStatus;
    planId: string | null;
    orderId: string | null;
    startsAt: Date | null;
    expiresAt: Date | null;
}

export interface SubscriberSubscriptionMatch {
    subscriberId: string;
    subscription: SubscriberSubscription;
}

export interface PaymentHookContext {
    order: BillingOrder;
    transaction: EntityManager;
}

export interface RefundHookContext extends PaymentHookContext {
    refundedAmountMinor: number;
}

export interface BillingHooks {
    onPaymentSucceeded?(context: PaymentHookContext): Promise<void>;
    onPaymentFailed?(context: PaymentHookContext): Promise<void>;
    onPaymentRefunded?(context: RefundHookContext): Promise<void>;
}

export interface BillingLogger {
    info(message: string, fields?: Record<string, unknown>): unknown;
    warn(message: string, fields?: Record<string, unknown>): unknown;
    error(message: string, fields?: Record<string, unknown>): unknown;
}

export type WebhookOutcome =
    | { status: "processed"; eventType: BillingEventType }
    | { status: "duplicate"; eventType: BillingEventType }
    | { status: "skipped"; eventType: BillingEventType; reason: string };
