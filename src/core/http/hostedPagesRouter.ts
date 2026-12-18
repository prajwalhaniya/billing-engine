import express, { type Router } from "express";
import { rateLimit } from "express-rate-limit";
import type { DataSource } from "typeorm";
import type { BillingService } from "../../domain/BillingService.js";
import { findApp } from "../apps/appService.js";
import { findOrderStatus, startAppCheckout } from "../payments/appCheckout.js";
import { ServerError } from "../errors.js";
import { renderNotFoundPage, renderPricingPage } from "../pages/pricingPage.js";
import { listPurchasablePlans } from "../plans/planService.js";
import { HostedCheckoutBody, IdParams } from "./schemas.js";

const CHECKOUTS_PER_MINUTE = 20;

export interface HostedPagesDependencies {
    dataSource: DataSource;
    billing: BillingService;
}

export function createHostedPagesRouter({ dataSource, billing }: HostedPagesDependencies): Router {
    const router = express.Router();
    const checkoutLimiter = rateLimit({ windowMs: 60 * 1000, limit: CHECKOUTS_PER_MINUTE, standardHeaders: "draft-7", legacyHeaders: false });

    router.get("/orders/:id/status", async (request, response) => {
        const { id } = IdParams.parse(request.params);
        response.set("cache-control", "no-store").json({ status: await findOrderStatus(dataSource, id) });
    });

    router.get("/:id", async (request, response) => {
        const appId = IdParams.safeParse(request.params);
        const app = appId.success ? await findApp(dataSource, appId.data.id).catch(ignoreNotFound) : null;
        if (!app) {
            response.status(404).type("html").send(renderNotFoundPage());
            return;
        }
        const plans = await listPurchasablePlans(dataSource, app.id);
        response.type("html").send(renderPricingPage(app, plans));
    });

    router.post("/:id/checkout", checkoutLimiter, async (request, response) => {
        const { id: appId } = IdParams.parse(request.params);
        const { planId, ...subscriber } = HostedCheckoutBody.parse(request.body);
        const checkout = await startAppCheckout(dataSource, billing, { appId, planId, subscriber });
        response.status(201).json({ orderId: checkout.orderId, checkoutParams: checkout.checkoutParams });
    });

    return router;
}

function ignoreNotFound(error: unknown): null {
    if (error instanceof ServerError && error.code === "not_found") {
        return null;
    }
    throw error;
}
