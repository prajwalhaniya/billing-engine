import { randomUUID } from "node:crypto";
import type { EntityManager } from "typeorm";
import type { BillingEvent } from "../src/data-access/entities/billingEventEntity.js";
import type { BillingOrder } from "../src/data-access/entities/billingOrderEntity.js";
import type { BillingRepository, LockedOrder, NewBillingOrder } from "../src/domain/BillingRepository.js";
import { BillingService, type BillingServiceDependencies } from "../src/domain/BillingService.js";
import { createCatalogPlanSource } from "../src/domain/catalogPlanSource.js";
import { BillingError } from "../src/domain/errors.js";
import { buildCursorPage, type CursorPage, type CursorPageRequest } from "../src/domain/pagination.js";
import type { BillingSubscriber, BillingLogger } from "../src/domain/types.js";
import type {
    CapturePaymentRequest,
    PaymentProvider,
    ProviderOrder,
    ProviderOrderRequest,
    ProviderWebhookEvent,
    WebhookRequest,
} from "../src/providers/PaymentProvider.js";

export const silentLogger: BillingLogger = {
    info: () => undefined,
    warn: () => undefined,
    error: () => undefined,
};

export class InMemoryBillingRepository implements BillingRepository {
    readonly orders: BillingOrder[] = [];
    readonly events: BillingEvent[] = [];

    async createOrder(newOrder: NewBillingOrder): Promise<BillingOrder> {
        const now = new Date();
        const order: BillingOrder = {
            ...newOrder,
            status: "created",
            providerPaymentId: null,
            paidAt: null,
            createdAt: now,
            updatedAt: now,
        };
        this.orders.push(order);
        return order;
    }

    async findSubscriberOrder(orderId: string, subscriberId: string): Promise<BillingOrder | null> {
        return this.orders.find((order) => order.id === orderId && order.subscriberId === subscriberId) ?? null;
    }

    async listSubscriberOrders(subscriberId: string, { limit, after }: CursorPageRequest): Promise<CursorPage<BillingOrder>> {
        const isBeforeCursor = (order: BillingOrder) =>
            !after || order.createdAt.getTime() < Date.parse(after.createdAt) || (order.createdAt.getTime() === Date.parse(after.createdAt) && order.id < after.id);
        const newestFirst = this.orders
            .filter((order) => order.subscriberId === subscriberId && isBeforeCursor(order))
            .sort((first, second) => second.createdAt.getTime() - first.createdAt.getTime() || second.id.localeCompare(first.id));
        return buildCursorPage(newestFirst.slice(0, limit + 1), limit, (order) => ({ createdAt: order.createdAt.toISOString(), id: order.id }));
    }

    async findPaidSubscriberOrders(subscriberId: string): Promise<BillingOrder[]> {
        return this.orders.filter((order) => order.subscriberId === subscriberId && order.status === "paid");
    }

    async findPaidOrdersByEmail(email: string): Promise<BillingOrder[]> {
        return this.orders.filter((order) => order.subscriberEmail === email && order.status === "paid");
    }

    async recordEvent(provider: string, event: ProviderWebhookEvent): Promise<BillingEvent> {
        const existingEvent = this.events.find(
            (stored) => stored.provider === provider && stored.providerEventId === event.providerEventId,
        );
        if (existingEvent) {
            return existingEvent;
        }

        const storedEvent: BillingEvent = {
            id: randomUUID(),
            provider,
            providerEventId: event.providerEventId,
            providerEventName: event.providerEventName,
            eventType: event.type,
            providerOrderId: event.providerOrderId,
            providerPaymentId: event.providerPaymentId,
            payload: event.payload,
            processedAt: null,
            failureReason: null,
            createdAt: new Date(),
        };
        this.events.push(storedEvent);
        return storedEvent;
    }

    async markEventProcessed(eventId: string, failureReason: string | null): Promise<void> {
        const storedEvent = this.events.find((event) => event.id === eventId);
        if (storedEvent) {
            storedEvent.processedAt = new Date();
            storedEvent.failureReason = failureReason;
        }
    }

    async withLockedOrder<T>(
        provider: string,
        providerOrderId: string,
        work: (locked: LockedOrder) => Promise<T>,
    ): Promise<T> {
        const order = this.orders.find(
            (candidate) => candidate.provider === provider && candidate.providerOrderId === providerOrderId,
        );
        if (!order) {
            throw new BillingError("order_not_found", `No billing order exists for ${provider} order ${providerOrderId}`);
        }

        const workingCopy = { ...order };
        const save = async () => {
            Object.assign(order, workingCopy);
        };
        return await work({ order: workingCopy, transaction: {} as EntityManager, save });
    }
}

export class FakeProvider implements PaymentProvider {
    readonly createdOrders: ProviderOrderRequest[] = [];
    readonly capturedPayments: CapturePaymentRequest[] = [];
    nextWebhookEvent: ProviderWebhookEvent | null = null;

    constructor(readonly name = "fakepay") {}

    async createOrder(request: ProviderOrderRequest): Promise<ProviderOrder> {
        this.createdOrders.push(request);
        const providerOrderId = `order_${this.createdOrders.length}`;
        return { providerOrderId, checkoutParams: { orderId: providerOrderId } };
    }

    verifyAndParseWebhook(_request: WebhookRequest): ProviderWebhookEvent {
        if (!this.nextWebhookEvent) {
            throw new BillingError("invalid_webhook_signature", "Fake provider has no event queued");
        }
        return this.nextWebhookEvent;
    }

    async capturePayment(request: CapturePaymentRequest): Promise<void> {
        this.capturedPayments.push(request);
    }
}

export function buildSubscriber(overrides: Partial<BillingSubscriber> = {}): BillingSubscriber {
    return { id: "user_1", email: "user_1@example.com", ...overrides };
}

export function buildWebhookEvent(overrides: Partial<ProviderWebhookEvent>): ProviderWebhookEvent {
    return {
        providerEventId: randomUUID(),
        providerEventName: "order.paid",
        type: "payment.succeeded",
        providerOrderId: "order_1",
        providerPaymentId: "pay_1",
        amountMinor: 1499,
        currency: "INR",
        payload: {},
        ...overrides,
    };
}

export function createTestBillingService(overrides: Partial<BillingServiceDependencies> = {}) {
    const provider = new FakeProvider();
    const repository = new InMemoryBillingRepository();
    const service = new BillingService({
        providers: [provider],
        plans: createCatalogPlanSource({
            pro: { amountMinor: 1499, currency: "INR", durationDays: 30 },
            lifetime: { amountMinor: 49999, currency: "INR" },
        }),
        repository,
        hooks: {},
        logger: silentLogger,
        captureAuthorizedPayments: false,
        ...overrides,
    });
    return { service, provider, repository };
}
