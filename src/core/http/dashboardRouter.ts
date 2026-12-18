import express, { type Response, type Router } from "express";
import { rateLimit } from "express-rate-limit";
import type { DataSource } from "typeorm";
import {
    archiveApp,
    createApp,
    findActiveApiKey,
    findApp,
    listApps,
    rotateApiKey,
    updateApp,
} from "../apps/appService.js";
import {
    authenticateAdmin,
    createFirstAdmin,
    isSetupRequired,
    issueSessionToken,
    readAdminSession,
} from "../auth/adminAuth.js";
import type { ServerConfig } from "../config.js";
import type { AppEntity } from "../entities/appEntity.js";
import type { AdminEntity } from "../entities/adminEntity.js";
import type { PlanEntity } from "../entities/planEntity.js";
import type { SubscriberEntity } from "../entities/subscriberEntity.js";
import { readInvoiceSettings, saveInvoiceSettings } from "../invoices/invoiceSettingsService.js";
import { archivePlan, createPlan, listAppPlans, updatePlan } from "../plans/planService.js";
import { buildOverview, listPayments, listSubscriberPayments, listSubscribers } from "../reports/reportService.js";
import { findSubscriber, updateSubscriber } from "../subscribers/subscriberService.js";
import {
    cancelSubscription,
    findSubscriptionView,
    grantSubscription,
    listSubscriptionChanges,
    type SubscriptionActor,
} from "../subscriptions/subscriptionService.js";
import { SESSION_COOKIE, adminSession, requireAdminSession } from "./authMiddleware.js";
import {
    CancelSubscriptionBody,
    CreateAppBody,
    CreatePlanBody,
    Credentials,
    GrantSubscriptionBody,
    IdParams,
    InvoiceSettingsBody,
    NumberedPageQuery,
    PaymentsQuery,
    SetupBody,
    SubscribersQuery,
    UpdateAppBody,
    UpdatePlanBody,
    UpdateSubscriberBody,
} from "./schemas.js";

const SESSION_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;
const LOGIN_ATTEMPTS_PER_WINDOW = 10;
const LOGIN_WINDOW_MS = 15 * 60 * 1000;

export interface DashboardRouterDependencies {
    dataSource: DataSource;
    config: ServerConfig;
}

export function createDashboardRouter({ dataSource, config }: DashboardRouterDependencies): Router {
    const router = express.Router();
    const loginLimiter = rateLimit({ windowMs: LOGIN_WINDOW_MS, limit: LOGIN_ATTEMPTS_PER_WINDOW, standardHeaders: "draft-7", legacyHeaders: false });

    const startSession = (response: Response, admin: AdminEntity) => {
        response.cookie(SESSION_COOKIE, issueSessionToken(admin, config.sessionSecret), {
            httpOnly: true,
            sameSite: "lax",
            secure: config.useSecureCookies,
            maxAge: SESSION_MAX_AGE_MS,
            path: "/",
        });
        response.json({ username: admin.username });
    };

    router.get("/auth/session", async (request, response) => {
        const session = await readAdminSession(dataSource, request.cookies?.[SESSION_COOKIE], config.sessionSecret);
        response.json({
            authenticated: session !== null,
            needsSetup: session === null && (await isSetupRequired(dataSource)),
            username: session?.username ?? null,
        });
    });

    router.post("/auth/setup", loginLimiter, async (request, response) => {
        startSession(response, await createFirstAdmin(dataSource, SetupBody.parse(request.body)));
    });

    router.post("/auth/login", loginLimiter, async (request, response) => {
        startSession(response, await authenticateAdmin(dataSource, Credentials.parse(request.body)));
    });

    router.post("/auth/logout", (_request, response) => {
        response.clearCookie(SESSION_COOKIE, { path: "/" });
        response.status(204).end();
    });

    router.use(requireAdminSession(dataSource, config.sessionSecret));

    router.get("/me", (_request, response) => {
        response.json({ username: adminSession(response).username, publicUrl: config.publicUrl });
    });

    router.get("/overview", async (_request, response) => {
        response.json(await buildOverview(dataSource));
    });

    router.get("/payments", async (request, response) => {
        response.json(await listPayments(dataSource, PaymentsQuery.parse(request.query)));
    });

    router.get("/subscribers", async (request, response) => {
        response.json(await listSubscribers(dataSource, SubscribersQuery.parse(request.query)));
    });

    router.get("/subscribers/:id", async (request, response) => {
        const { id } = IdParams.parse(request.params);
        const subscriber = await findSubscriber(dataSource, id);
        const [app, subscription] = await Promise.all([findApp(dataSource, subscriber.appId), findSubscriptionView(dataSource, subscriber)]);
        response.json({ subscriber: toSubscriberResponse(subscriber, app), subscription });
    });

    router.get("/subscribers/:id/payments", async (request, response) => {
        const { id } = IdParams.parse(request.params);
        const subscriber = await findSubscriber(dataSource, id);
        response.json(await listSubscriberPayments(dataSource, subscriber.id, NumberedPageQuery.parse(request.query)));
    });

    router.get("/subscribers/:id/changes", async (request, response) => {
        const { id } = IdParams.parse(request.params);
        const subscriber = await findSubscriber(dataSource, id);
        response.json(await listSubscriptionChanges(dataSource, subscriber.id, NumberedPageQuery.parse(request.query)));
    });

    router.patch("/subscribers/:id", async (request, response) => {
        const { id } = IdParams.parse(request.params);
        const subscriber = await updateSubscriber(dataSource, id, UpdateSubscriberBody.parse(request.body));
        response.json({ subscriber: toSubscriberResponse(subscriber, await findApp(dataSource, subscriber.appId)) });
    });

    router.post("/subscribers/:id/subscription", async (request, response) => {
        const { id } = IdParams.parse(request.params);
        const grant = GrantSubscriptionBody.parse(request.body);
        const subscriber = await findSubscriber(dataSource, id);
        response.json({ subscription: await grantSubscription(dataSource, subscriber, grant, adminActor(response)) });
    });

    router.post("/subscribers/:id/subscription/cancel", async (request, response) => {
        const { id } = IdParams.parse(request.params);
        const { note } = CancelSubscriptionBody.parse(request.body ?? {});
        const subscriber = await findSubscriber(dataSource, id);
        response.json({ subscription: await cancelSubscription(dataSource, subscriber, adminActor(response), note) });
    });

    router.get("/apps", async (_request, response) => {
        const apps = await listApps(dataSource);
        response.json({ apps: apps.map(toAppSummary) });
    });

    router.post("/apps", async (request, response) => {
        const app = await createApp(dataSource, CreateAppBody.parse(request.body));
        response.status(201).json(await toAppDetails(app));
    });

    router.get("/apps/:id", async (request, response) => {
        const { id } = IdParams.parse(request.params);
        response.json(await toAppDetails(await findApp(dataSource, id)));
    });

    router.patch("/apps/:id", async (request, response) => {
        const { id } = IdParams.parse(request.params);
        const app = await updateApp(dataSource, id, UpdateAppBody.parse(request.body));
        response.json(await toAppDetails(app));
    });

    router.delete("/apps/:id", async (request, response) => {
        const { id } = IdParams.parse(request.params);
        await archiveApp(dataSource, id);
        response.status(204).end();
    });

    router.post("/apps/:id/api-key", async (request, response) => {
        const { id } = IdParams.parse(request.params);
        response.status(201).json({ apiKey: await rotateApiKey(dataSource, id) });
    });

    router.get("/apps/:id/plans", async (request, response) => {
        const { id } = IdParams.parse(request.params);
        const plans = await listAppPlans(dataSource, id);
        response.json({ plans: plans.map(toPlanResponse) });
    });

    router.post("/apps/:id/plans", async (request, response) => {
        const { id } = IdParams.parse(request.params);
        const plan = await createPlan(dataSource, id, CreatePlanBody.parse(request.body));
        response.status(201).json(toPlanResponse(plan));
    });

    router.patch("/plans/:id", async (request, response) => {
        const { id } = IdParams.parse(request.params);
        const plan = await updatePlan(dataSource, id, UpdatePlanBody.parse(request.body));
        response.json(toPlanResponse(plan));
    });

    router.delete("/plans/:id", async (request, response) => {
        const { id } = IdParams.parse(request.params);
        await archivePlan(dataSource, id);
        response.status(204).end();
    });

    router.get("/invoice-settings", async (_request, response) => {
        response.json({ settings: await readInvoiceSettings(dataSource) });
    });

    router.put("/invoice-settings", async (request, response) => {
        response.json({ settings: await saveInvoiceSettings(dataSource, InvoiceSettingsBody.parse(request.body)) });
    });

    async function toAppDetails(app: AppEntity) {
        return {
            ...toAppSummary(app),
            webhookSecret: app.webhookSecret,
            pricingHeadline: app.pricingHeadline,
            pricingSubtitle: app.pricingSubtitle,
            apiKey: await findActiveApiKey(dataSource, app.id),
            pricingPageUrl: `${config.publicUrl}/pay/${app.id}`,
            webhookUrl: `${config.publicUrl}/webhooks/razorpay`,
        };
    }

    return router;
}

function adminActor(response: Response): SubscriptionActor {
    return { type: "admin", name: adminSession(response).username };
}

function toSubscriberResponse(subscriber: SubscriberEntity, app: AppEntity) {
    return {
        id: subscriber.id,
        appId: subscriber.appId,
        appName: app.name,
        externalId: subscriber.externalId,
        email: subscriber.email,
        name: subscriber.name,
        phone: subscriber.phone,
        createdAt: subscriber.createdAt,
    };
}

function toAppSummary(app: AppEntity) {
    return { id: app.id, name: app.name, domain: app.domain, callbackUrl: app.callbackUrl, createdAt: app.createdAt };
}

function toPlanResponse(plan: PlanEntity) {
    return {
        id: plan.id,
        appId: plan.appId,
        name: plan.name,
        amountMinor: plan.amountMinor,
        currency: plan.currency,
        billingInterval: plan.billingInterval,
        features: plan.features,
        isActive: plan.isActive,
        createdAt: plan.createdAt,
    };
}
