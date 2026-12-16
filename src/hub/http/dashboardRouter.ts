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
import type { HubConfig } from "../config.js";
import type { HubAdmin, HubApp, HubPlan } from "../entities.js";
import { readInvoiceSettings, saveInvoiceSettings } from "../invoices/invoiceSettingsService.js";
import { archivePlan, createPlan, listAppPlans, updatePlan } from "../plans/planService.js";
import { buildOverview, listPayments, listSubscribers } from "../reports/reportService.js";
import { SESSION_COOKIE, adminSession, requireAdminSession } from "./authMiddleware.js";
import {
    CreateAppBody,
    CreatePlanBody,
    Credentials,
    IdParams,
    InvoiceSettingsBody,
    PageQuery,
    PaymentsQuery,
    SetupBody,
    UpdateAppBody,
    UpdatePlanBody,
} from "./schemas.js";

const SESSION_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;
const LOGIN_ATTEMPTS_PER_WINDOW = 10;
const LOGIN_WINDOW_MS = 15 * 60 * 1000;

export interface DashboardRouterDependencies {
    dataSource: DataSource;
    config: HubConfig;
}

export function createDashboardRouter({ dataSource, config }: DashboardRouterDependencies): Router {
    const router = express.Router();
    const loginLimiter = rateLimit({ windowMs: LOGIN_WINDOW_MS, limit: LOGIN_ATTEMPTS_PER_WINDOW, standardHeaders: "draft-7", legacyHeaders: false });

    const startSession = (response: Response, admin: HubAdmin) => {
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

    router.get("/customers", async (request, response) => {
        response.json(await listSubscribers(dataSource, PageQuery.parse(request.query)));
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

    async function toAppDetails(app: HubApp) {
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

function toAppSummary(app: HubApp) {
    return { id: app.id, name: app.name, domain: app.domain, callbackUrl: app.callbackUrl, createdAt: app.createdAt };
}

function toPlanResponse(plan: HubPlan) {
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
