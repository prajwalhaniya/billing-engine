import express, { type Router } from "express";
import type { DataSource } from "typeorm";
import type { BillingService } from "../../domain/BillingService.js";
import { findAppOrder, startHubCheckout } from "../checkout/hubCheckout.js";
import { listPurchasablePlans } from "../plans/planService.js";
import { findCustomerSubscription } from "../subscriptions/subscriptionService.js";
import { authenticatedApp, requireAppApiKey } from "./authMiddleware.js";
import { ApiCheckoutBody, IdParams, SubscriptionQuery } from "./schemas.js";

export interface PublicApiDependencies {
    dataSource: DataSource;
    billing: BillingService;
    publicUrl: string;
}

export function createPublicApiRouter({ dataSource, billing, publicUrl }: PublicApiDependencies): Router {
    const router = express.Router();
    router.use(requireAppApiKey(dataSource));

    router.get("/plans", async (_request, response) => {
        const plans = await listPurchasablePlans(dataSource, authenticatedApp(response).id);
        response.json({
            plans: plans.map((plan) => ({
                id: plan.id,
                name: plan.name,
                amountMinor: plan.amountMinor,
                currency: plan.currency,
                billingInterval: plan.billingInterval,
                features: plan.features,
            })),
        });
    });

    router.post("/checkout", async (request, response) => {
        const { planId, customer } = ApiCheckoutBody.parse(request.body);
        const app = authenticatedApp(response);
        const checkout = await startHubCheckout(dataSource, billing, { appId: app.id, planId, customer });
        response.status(201).json({
            ...checkout,
            statusUrl: `${publicUrl}/v1/orders/${checkout.orderId}`,
        });
    });

    router.get("/orders/:id", async (request, response) => {
        const { id } = IdParams.parse(request.params);
        response.json(await findAppOrder(dataSource, authenticatedApp(response).id, id));
    });

    router.get("/subscription", async (request, response) => {
        const lookup = SubscriptionQuery.parse(request.query);
        const subscription = await findCustomerSubscription(dataSource, authenticatedApp(response).id, lookup);
        response.json({ subscription });
    });

    return router;
}
