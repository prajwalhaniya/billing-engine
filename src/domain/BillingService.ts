import { randomUUID } from "node:crypto";
import type { IncomingHttpHeaders } from "node:http";
import type { BillingOrder } from "../data-access/entities/billingOrderEntity.js";
import type { PaymentProvider, ProviderWebhookEvent } from "../providers/PaymentProvider.js";
import type { BillingRepository, LockedOrder } from "./BillingRepository.js";
import { computeSubscriberSubscription } from "./subscriberSubscription.js";
import type { CursorPage, CursorPageRequest } from "./pagination.js";
import { BillingError, isBillingError, type BillingErrorCode } from "./errors.js";
import type {
    BillingHooks,
    BillingLogger,
    CheckoutRequest,
    CheckoutSession,
    SubscriberSubscription,
    SubscriberSubscriptionMatch,
    OrderStatus,
    Plan,
    PlanCatalog,
    PlanSource,
    WebhookOutcome,
} from "./types.js";

export interface BillingServiceDependencies {
    providers: PaymentProvider[];
    plans: PlanSource;
    repository: BillingRepository;
    hooks: BillingHooks;
    logger: BillingLogger;
    captureAuthorizedPayments: boolean;
}

export interface IncomingWebhook {
    providerName: string;
    rawBody: Buffer;
    headers: IncomingHttpHeaders;
}

const PAYABLE_STATUSES = new Set<OrderStatus>(["created", "failed"]);

const UNPROCESSABLE_EVENT_ERRORS = new Set<BillingErrorCode>([
    "order_not_found",
    "amount_mismatch",
    "invalid_webhook_payload",
]);

export class BillingService {
    private readonly providersByName: Map<string, PaymentProvider>;
    private readonly defaultProvider: PaymentProvider;

    constructor(private readonly dependencies: BillingServiceDependencies) {
        this.providersByName = new Map(dependencies.providers.map((provider) => [provider.name, provider]));
        this.defaultProvider = dependencies.providers[0];
    }

    async listPlans(): Promise<PlanCatalog> {
        return await this.dependencies.plans.listPlans();
    }

    async createCheckout({ subscriber, planId, providerName }: CheckoutRequest): Promise<CheckoutSession> {
        const plan = await this.findPlan(planId);
        const provider = providerName ? this.findProvider(providerName) : this.defaultProvider;
        const orderId = randomUUID();

        const providerOrder = await provider.createOrder({
            amountMinor: plan.amountMinor,
            currency: plan.currency,
            receipt: orderId,
            notes: { billingOrderId: orderId, planId, subscriberId: subscriber.id, ...(plan.appId ? { appId: plan.appId } : {}) },
            subscriber,
        });

        await this.dependencies.repository.createOrder({
            id: orderId,
            appId: plan.appId ?? null,
            provider: provider.name,
            providerOrderId: providerOrder.providerOrderId,
            subscriberId: subscriber.id,
            subscriberEmail: subscriber.email,
            subscriberName: subscriber.name ?? null,
            planId,
            accessDurationDays: plan.durationDays ?? null,
            amountMinor: plan.amountMinor,
            currency: plan.currency,
        });
        this.dependencies.logger.info("billing order created", { orderId, provider: provider.name, planId });

        return {
            orderId,
            provider: provider.name,
            planId,
            amountMinor: plan.amountMinor,
            currency: plan.currency,
            checkoutParams: providerOrder.checkoutParams,
        };
    }

    async getSubscriberOrder(orderId: string, subscriberId: string): Promise<BillingOrder> {
        const order = await this.dependencies.repository.findSubscriberOrder(orderId, subscriberId);
        if (!order) {
            throw new BillingError("order_not_found", `Order ${orderId} not found`);
        }
        return order;
    }

    async listSubscriberOrders(subscriberId: string, page: CursorPageRequest): Promise<CursorPage<BillingOrder>> {
        return await this.dependencies.repository.listSubscriberOrders(subscriberId, page);
    }

    async getSubscriberSubscription(subscriberId: string, now = new Date()): Promise<SubscriberSubscription> {
        const paidOrders = await this.dependencies.repository.findPaidSubscriberOrders(subscriberId);
        return computeSubscriberSubscription(paidOrders, now);
    }

    async getSubscriptionsByEmail(email: string, now = new Date()): Promise<SubscriberSubscriptionMatch[]> {
        const paidOrders = await this.dependencies.repository.findPaidOrdersByEmail(normalizeEmail(email));
        const paidOrdersBySubscriber = groupBySubscriberId(paidOrders);

        return [...paidOrdersBySubscriber].map(([subscriberId, subscriberOrders]) => ({
            subscriberId,
            subscription: computeSubscriberSubscription(subscriberOrders, now),
        }));
    }

    async handleWebhook({ providerName, rawBody, headers }: IncomingWebhook): Promise<WebhookOutcome> {
        const provider = this.findProvider(providerName);
        const event = provider.verifyAndParseWebhook({ rawBody, headers });
        const storedEvent = await this.dependencies.repository.recordEvent(provider.name, event);

        if (storedEvent.processedAt) {
            return { status: "duplicate", eventType: event.type };
        }

        const skipReason = await this.applyEventUnlessUnprocessable(provider, event);
        await this.dependencies.repository.markEventProcessed(storedEvent.id, skipReason);

        if (skipReason) {
            return { status: "skipped", eventType: event.type, reason: skipReason };
        }
        return { status: "processed", eventType: event.type };
    }

    private async applyEventUnlessUnprocessable(
        provider: PaymentProvider,
        event: ProviderWebhookEvent,
    ): Promise<string | null> {
        try {
            await this.applyEvent(provider, event);
            return null;
        } catch (error) {
            const isUnprocessable = isBillingError(error) && UNPROCESSABLE_EVENT_ERRORS.has(error.code);
            if (!isUnprocessable) {
                throw error;
            }
            this.dependencies.logger.error("webhook event could not be applied", {
                provider: provider.name,
                providerEventId: event.providerEventId,
                reason: error.message,
            });
            return error.message;
        }
    }

    private async applyEvent(provider: PaymentProvider, event: ProviderWebhookEvent): Promise<void> {
        switch (event.type) {
            case "payment.authorized":
                return await this.captureIfConfigured(provider, event);
            case "payment.succeeded":
                return await this.withEventOrder(provider, event, (locked) => this.markPaid(locked, event));
            case "payment.failed":
                return await this.withEventOrder(provider, event, (locked) => this.markFailed(locked, event));
            case "payment.refunded":
                return await this.withEventOrder(provider, event, (locked) => this.markRefunded(locked, event));
            case "ignored":
                return;
        }
    }

    private async captureIfConfigured(provider: PaymentProvider, event: ProviderWebhookEvent): Promise<void> {
        if (!this.dependencies.captureAuthorizedPayments) {
            return;
        }
        const { providerPaymentId, amountMinor, currency } = requireEventFields(event);
        await provider.capturePayment({ providerPaymentId, amountMinor, currency });
    }

    private async withEventOrder(
        provider: PaymentProvider,
        event: ProviderWebhookEvent,
        work: (locked: LockedOrder) => Promise<void>,
    ): Promise<void> {
        if (!event.providerOrderId) {
            throw new BillingError("order_not_found", `${event.providerEventName} event has no order id`);
        }
        await this.dependencies.repository.withLockedOrder(provider.name, event.providerOrderId, work);
    }

    private async markPaid(locked: LockedOrder, event: ProviderWebhookEvent): Promise<void> {
        const { order, transaction } = locked;
        if (!PAYABLE_STATUSES.has(order.status)) {
            return;
        }

        const { providerPaymentId, amountMinor, currency } = requireEventFields(event);
        const isFullAmount = amountMinor === order.amountMinor && currency === order.currency;
        if (!isFullAmount) {
            throw new BillingError(
                "amount_mismatch",
                `Order ${order.id} expects ${order.amountMinor} ${order.currency} but was paid ${amountMinor} ${currency}`,
            );
        }

        order.status = "paid";
        order.providerPaymentId = providerPaymentId;
        order.paidAt = new Date();
        await locked.save();
        await this.dependencies.hooks.onPaymentSucceeded?.({ order, transaction });
        this.dependencies.logger.info("billing order paid", { orderId: order.id, providerPaymentId });
    }

    private async markFailed(locked: LockedOrder, event: ProviderWebhookEvent): Promise<void> {
        const { order, transaction } = locked;
        if (order.status !== "created") {
            return;
        }

        order.status = "failed";
        order.providerPaymentId = event.providerPaymentId;
        await locked.save();
        await this.dependencies.hooks.onPaymentFailed?.({ order, transaction });
        this.dependencies.logger.warn("billing payment failed", { orderId: order.id });
    }

    private async markRefunded(locked: LockedOrder, event: ProviderWebhookEvent): Promise<void> {
        const { order, transaction } = locked;
        if (order.status !== "paid") {
            return;
        }

        const { amountMinor: refundedAmountMinor } = requireEventFields(event);
        const isFullRefund = refundedAmountMinor >= order.amountMinor;
        if (isFullRefund) {
            order.status = "refunded";
            await locked.save();
        }
        await this.dependencies.hooks.onPaymentRefunded?.({ order, transaction, refundedAmountMinor });
        this.dependencies.logger.info("billing payment refunded", { orderId: order.id, refundedAmountMinor });
    }

    private async findPlan(planId: string): Promise<Plan> {
        const plan = await this.dependencies.plans.findPlan(planId);
        if (!plan) {
            throw new BillingError("unknown_plan", `Plan "${planId}" does not exist`);
        }
        return plan;
    }

    private findProvider(providerName: string): PaymentProvider {
        const provider = this.providersByName.get(providerName);
        if (!provider) {
            throw new BillingError("unknown_provider", `Payment provider "${providerName}" is not configured`);
        }
        return provider;
    }
}

function normalizeEmail(email: string): string {
    return email.trim().toLowerCase();
}

function groupBySubscriberId(orders: BillingOrder[]): Map<string, BillingOrder[]> {
    const ordersBySubscriber = new Map<string, BillingOrder[]>();
    for (const order of orders) {
        const subscriberOrders = ordersBySubscriber.get(order.subscriberId) ?? [];
        subscriberOrders.push(order);
        ordersBySubscriber.set(order.subscriberId, subscriberOrders);
    }
    return ordersBySubscriber;
}

function requireEventFields(event: ProviderWebhookEvent) {
    const { providerPaymentId, amountMinor, currency } = event;
    if (providerPaymentId === null || amountMinor === null || currency === null) {
        throw new BillingError(
            "invalid_webhook_payload",
            `${event.providerEventName} event ${event.providerEventId} is missing payment id, amount or currency`,
        );
    }
    return { providerPaymentId, amountMinor, currency };
}
