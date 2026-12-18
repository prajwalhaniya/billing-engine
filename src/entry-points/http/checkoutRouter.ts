import express, { type Request, type Router } from "express";
import { z } from "zod";
import type { BillingService } from "../../domain/BillingService.js";
import { BillingError } from "../../domain/errors.js";
import { CursorPageQuery, toCursorPageRequest } from "../../domain/pagination.js";
import type { BillingSubscriber, BillingLogger, SubscriberSubscription } from "../../domain/types.js";
import type { BillingOrder } from "../../data-access/entities/billingOrderEntity.js";
import { createBillingErrorHandler } from "./billingErrorHandler.js";

export type SubscriberResolver = (
    request: Request,
) => Partial<BillingSubscriber> | undefined | Promise<Partial<BillingSubscriber> | undefined>;

const ResolvedSubscriber = z.object({
    id: z.string().min(1),
    email: z.string().trim().toLowerCase().pipe(z.email()),
    name: z.string().trim().min(1).max(200).optional().catch(undefined),
});

const CreateCheckoutBody = z.object({
    planId: z.string().min(1),
    provider: z.string().min(1).optional(),
});

const OrderParams = z.object({
    orderId: z.uuid(),
});

export function createCheckoutRouter(
    service: BillingService,
    resolveSubscriber: SubscriberResolver,
    logger: BillingLogger,
): Router {
    const router = express.Router();
    router.use(express.json({ limit: "10kb" }));

    router.get("/plans", async (_request, response) => {
        response.json({ plans: await service.listPlans() });
    });

    router.get("/me", async (request, response) => {
        const subscriber = await requireSubscriber(request, resolveSubscriber);
        const subscription = await service.getSubscriberSubscription(subscriber.id);
        response.json({ subscriber, subscription: toSubscriptionResponse(subscription) });
    });

    router.get("/me/orders", async (request, response) => {
        const subscriber = await requireSubscriber(request, resolveSubscriber);
        const page = await service.listSubscriberOrders(subscriber.id, toCursorPageRequest(CursorPageQuery.parse(request.query)));
        response.json({ orders: page.items.map(toOrderResponse), nextCursor: page.nextCursor });
    });

    router.post("/orders", async (request, response) => {
        const { planId, provider } = CreateCheckoutBody.parse(request.body);
        const subscriber = await requireSubscriber(request, resolveSubscriber);
        const checkout = await service.createCheckout({ subscriber, planId, providerName: provider });
        response.status(201).json(checkout);
    });

    router.get("/orders/:orderId", async (request, response) => {
        const { orderId } = OrderParams.parse(request.params);
        const subscriber = await requireSubscriber(request, resolveSubscriber);
        const order = await service.getSubscriberOrder(orderId, subscriber.id);
        response.json(toOrderResponse(order));
    });

    router.use(createBillingErrorHandler(logger));
    return router;
}

async function requireSubscriber(request: Request, resolveSubscriber: SubscriberResolver): Promise<BillingSubscriber> {
    const resolvedSubscriber = await resolveSubscriber(request);
    if (!resolvedSubscriber?.id) {
        throw new BillingError("unauthenticated", "Sign in to manage payments");
    }

    const parsedSubscriber = ResolvedSubscriber.safeParse(resolvedSubscriber);
    if (!parsedSubscriber.success) {
        throw new BillingError("subscriber_email_required", "Add a valid email address to your account to continue");
    }
    return parsedSubscriber.data;
}

function toSubscriptionResponse(subscription: SubscriberSubscription) {
    return {
        ...subscription,
        isLifetime: subscription.status === "active" && subscription.expiresAt === null,
    };
}

function toOrderResponse(order: BillingOrder) {
    return {
        orderId: order.id,
        provider: order.provider,
        planId: order.planId,
        amountMinor: order.amountMinor,
        currency: order.currency,
        status: order.status,
        accessDurationDays: order.accessDurationDays,
        paidAt: order.paidAt,
        createdAt: order.createdAt,
    };
}
