import express, { type Request, type Router } from "express";
import { z } from "zod";
import type { BillingService } from "../../domain/BillingService.js";
import { BillingError } from "../../domain/errors.js";
import type { BillingLogger } from "../../domain/types.js";
import type { BillingOrder } from "../../data-access/entities.js";
import { createBillingErrorHandler } from "./billingErrorHandler.js";

export type CustomerIdResolver = (request: Request) => string | undefined | Promise<string | undefined>;

const CreateCheckoutBody = z.object({
    planId: z.string().min(1),
    provider: z.string().min(1).optional(),
});

const OrderParams = z.object({
    orderId: z.uuid(),
});

export function createCheckoutRouter(
    service: BillingService,
    resolveCustomerId: CustomerIdResolver,
    logger: BillingLogger,
): Router {
    const router = express.Router();
    router.use(express.json({ limit: "10kb" }));

    router.get("/plans", (_request, response) => {
        response.json({ plans: service.listPlans() });
    });

    router.post("/orders", async (request, response) => {
        const { planId, provider } = CreateCheckoutBody.parse(request.body);
        const customerId = await requireCustomerId(request, resolveCustomerId);
        const checkout = await service.createCheckout({ customerId, planId, providerName: provider });
        response.status(201).json(checkout);
    });

    router.get("/orders/:orderId", async (request, response) => {
        const { orderId } = OrderParams.parse(request.params);
        const customerId = await requireCustomerId(request, resolveCustomerId);
        const order = await service.getCustomerOrder(orderId, customerId);
        response.json(toOrderResponse(order));
    });

    router.use(createBillingErrorHandler(logger));
    return router;
}

async function requireCustomerId(request: Request, resolveCustomerId: CustomerIdResolver): Promise<string> {
    const customerId = await resolveCustomerId(request);
    if (!customerId) {
        throw new BillingError("unauthenticated", "Sign in to manage payments");
    }
    return customerId;
}

function toOrderResponse(order: BillingOrder) {
    return {
        orderId: order.id,
        provider: order.provider,
        planId: order.planId,
        amountMinor: order.amountMinor,
        currency: order.currency,
        status: order.status,
        paidAt: order.paidAt,
        createdAt: order.createdAt,
    };
}
