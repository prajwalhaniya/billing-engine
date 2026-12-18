import express, { type Response, type Router } from "express";
import type { DataSource } from "typeorm";
import type { BillingService } from "../../domain/BillingService.js";
import type { SubscriberEntity } from "../entities/subscriberEntity.js";
import { findAppOrder, startAppCheckout } from "../payments/appCheckout.js";
import { listPurchasablePlans } from "../plans/planService.js";
import {
    findSubscriberByEmail,
    findSubscriberByExternalId,
    listAppSubscribers,
    type SubscriberFilter,
    requireSubscriberByExternalId,
    saveSubscriberByExternalId,
} from "../subscribers/subscriberService.js";
import {
    cancelSubscription,
    findSubscriptionView,
    findSubscriptionViews,
    grantSubscription,
    type SubscriptionActor,
    type SubscriptionView,
} from "../subscriptions/subscriptionService.js";
import { toCursorPageRequest } from "../../domain/pagination.js";
import { authenticatedApp, requireAppApiKey } from "./authMiddleware.js";
import {
    ApiCheckoutBody,
    CancelSubscriptionBody,
    ExternalIdParams,
    GrantSubscriptionBody,
    IdParams,
    SubscriberBody,
    SubscriberListQuery,
    SubscriptionQuery,
} from "./schemas.js";

export interface PublicApiDependencies {
    dataSource: DataSource;
    billing: BillingService;
    publicUrl: string;
}

const APP_ACTOR: SubscriptionActor = { type: "app" };

export function createPublicApiRouter({ dataSource, billing, publicUrl }: PublicApiDependencies): Router {
    const router = express.Router();
    router.use(requireAppApiKey(dataSource));

    const appId = (response: Response) => authenticatedApp(response).id;

    router.get("/plans", async (_request, response) => {
        const plans = await listPurchasablePlans(dataSource, appId(response));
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

    router.get("/subscribers", async (request, response) => {
        const { email, phone, ...pageQuery } = SubscriberListQuery.parse(request.query);
        const filter: SubscriberFilter = email ? { email } : phone ? { phone } : null;
        const page = await listAppSubscribers(dataSource, appId(response), filter, toCursorPageRequest(pageQuery));
        const subscriptions = await findSubscriptionViews(dataSource, page.items);
        response.json({
            subscribers: page.items.map((subscriber) => ({
                subscriber: toSubscriberResponse(subscriber),
                subscription: subscriptions.get(subscriber.id),
            })),
            nextCursor: page.nextCursor,
        });
    });

    router.put("/subscribers/:externalId", async (request, response) => {
        const { externalId } = ExternalIdParams.parse(request.params);
        const details = SubscriberBody.parse(request.body);
        const { subscriber, created } = await saveSubscriberByExternalId(dataSource, appId(response), externalId, details);
        response.status(created ? 201 : 200).json({ subscriber: toSubscriberResponse(subscriber) });
    });

    router.get("/subscribers/:externalId", async (request, response) => {
        const { externalId } = ExternalIdParams.parse(request.params);
        const subscriber = await requireSubscriberByExternalId(dataSource, appId(response), externalId);
        const subscription = await findSubscriptionView(dataSource, subscriber);
        response.json({ subscriber: toSubscriberResponse(subscriber), subscription });
    });

    router.get("/subscribers/:externalId/subscription", async (request, response) => {
        const { externalId } = ExternalIdParams.parse(request.params);
        const subscriber = await findSubscriberByExternalId(dataSource, appId(response), externalId);
        response.json({ subscription: await findSubscriptionView(dataSource, subscriber) });
    });

    router.post("/subscribers/:externalId/subscription", async (request, response) => {
        const { externalId } = ExternalIdParams.parse(request.params);
        const grant = GrantSubscriptionBody.parse(request.body);
        const subscriber = await requireSubscriberByExternalId(dataSource, appId(response), externalId);
        response.json({ subscription: await grantSubscription(dataSource, subscriber, grant, APP_ACTOR) });
    });

    router.post("/subscribers/:externalId/subscription/cancel", async (request, response) => {
        const { externalId } = ExternalIdParams.parse(request.params);
        const { note } = CancelSubscriptionBody.parse(request.body ?? {});
        const subscriber = await requireSubscriberByExternalId(dataSource, appId(response), externalId);
        response.json({ subscription: await cancelSubscription(dataSource, subscriber, APP_ACTOR, note) });
    });

    router.post("/checkout", async (request, response) => {
        const { planId, subscriber } = ApiCheckoutBody.parse(request.body);
        const checkout = await startAppCheckout(dataSource, billing, { appId: appId(response), planId, subscriber });
        response.status(201).json({
            ...checkout,
            statusUrl: `${publicUrl}/v1/orders/${checkout.orderId}`,
        });
    });

    router.get("/orders/:id", async (request, response) => {
        const { id } = IdParams.parse(request.params);
        response.json(await findAppOrder(dataSource, appId(response), id));
    });

    router.get("/subscription", async (request, response) => {
        const lookup = SubscriptionQuery.parse(request.query);
        const subscriber =
            "email" in lookup
                ? await findSubscriberByEmail(dataSource, appId(response), lookup.email)
                : await findSubscriberByExternalId(dataSource, appId(response), lookup.externalId);
        response.json({ subscription: toSubscriptionSummary(await findSubscriptionView(dataSource, subscriber)) });
    });

    return router;
}

function toSubscriberResponse(subscriber: SubscriberEntity) {
    return {
        id: subscriber.id,
        externalId: subscriber.externalId,
        email: subscriber.email,
        name: subscriber.name,
        phone: subscriber.phone,
        createdAt: subscriber.createdAt,
    };
}

function toSubscriptionSummary(view: SubscriptionView) {
    if (view.status === "none") {
        return null;
    }
    const { status, planId, planName, currentPeriodStart, currentPeriodEnd } = view;
    return { status, planId, planName, currentPeriodStart, currentPeriodEnd };
}
