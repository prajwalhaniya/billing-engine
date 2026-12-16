import express, { type Request, type Router } from "express";
import { z } from "zod";
import type { BillingService } from "../../domain/BillingService.js";
import { BillingError } from "../../domain/errors.js";
import type { BillingCustomer, BillingLogger, CustomerSubscription } from "../../domain/types.js";
import type { BillingOrder } from "../../data-access/entities.js";
import { createBillingErrorHandler } from "./billingErrorHandler.js";

export type CustomerResolver = (
    request: Request,
) => Partial<BillingCustomer> | undefined | Promise<Partial<BillingCustomer> | undefined>;

const MAX_ORDERS_PER_PAGE = 50;

const ResolvedCustomer = z.object({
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
    resolveCustomer: CustomerResolver,
    logger: BillingLogger,
): Router {
    const router = express.Router();
    router.use(express.json({ limit: "10kb" }));

    router.get("/plans", async (_request, response) => {
        response.json({ plans: await service.listPlans() });
    });

    router.get("/me", async (request, response) => {
        const customer = await requireCustomer(request, resolveCustomer);
        const subscription = await service.getCustomerSubscription(customer.id);
        response.json({ customer, subscription: toSubscriptionResponse(subscription) });
    });

    router.get("/me/orders", async (request, response) => {
        const customer = await requireCustomer(request, resolveCustomer);
        const orders = await service.listCustomerOrders(customer.id, MAX_ORDERS_PER_PAGE);
        response.json({ orders: orders.map(toOrderResponse) });
    });

    router.post("/orders", async (request, response) => {
        const { planId, provider } = CreateCheckoutBody.parse(request.body);
        const customer = await requireCustomer(request, resolveCustomer);
        const checkout = await service.createCheckout({ customer, planId, providerName: provider });
        response.status(201).json(checkout);
    });

    router.get("/orders/:orderId", async (request, response) => {
        const { orderId } = OrderParams.parse(request.params);
        const customer = await requireCustomer(request, resolveCustomer);
        const order = await service.getCustomerOrder(orderId, customer.id);
        response.json(toOrderResponse(order));
    });

    router.use(createBillingErrorHandler(logger));
    return router;
}

async function requireCustomer(request: Request, resolveCustomer: CustomerResolver): Promise<BillingCustomer> {
    const resolvedCustomer = await resolveCustomer(request);
    if (!resolvedCustomer?.id) {
        throw new BillingError("unauthenticated", "Sign in to manage payments");
    }

    const parsedCustomer = ResolvedCustomer.safeParse(resolvedCustomer);
    if (!parsedCustomer.success) {
        throw new BillingError("customer_email_required", "Add a valid email address to your account to continue");
    }
    return parsedCustomer.data;
}

function toSubscriptionResponse(subscription: CustomerSubscription) {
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
