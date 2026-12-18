import { existsSync } from "node:fs";
import path from "node:path";
import cookieParser from "cookie-parser";
import express, { type Express, type RequestHandler } from "express";
import type { DataSource } from "typeorm";
import type { BillingService } from "../../domain/BillingService.js";
import type { BillingLogger } from "../../domain/types.js";
import { createWebhookRouter } from "../../entry-points/http/webhookRouter.js";
import type { ServerConfig } from "../config.js";
import { createDashboardRouter } from "./dashboardRouter.js";
import { createHostedPagesRouter } from "./hostedPagesRouter.js";
import { createServerErrorHandler } from "./serverErrorHandler.js";
import { createPublicApiRouter } from "./publicApiRouter.js";

const SERVER_ROUTE_PREFIXES = ["/v1", "/pay", "/webhooks", "/dashboard/api", "/health"];

export interface ServerAppDependencies {
    config: ServerConfig;
    dataSource: DataSource;
    billing: BillingService;
    logger: BillingLogger;
}

export function createServerApp({ config, dataSource, billing, logger }: ServerAppDependencies): Express {
    const app = express();
    app.disable("x-powered-by");
    app.set("trust proxy", config.trustProxy);
    app.use(baselineSecurityHeaders);

    app.get("/health", (_request, response) => {
        response.json({ status: "ok" });
    });

    app.use("/webhooks", createWebhookRouter(billing, logger));
    app.use(cookieParser());
    app.use(express.json({ limit: "100kb" }));

    app.use("/v1", createPublicApiRouter({ dataSource, billing, publicUrl: config.publicUrl }));
    app.use("/pay", createHostedPagesRouter({ dataSource, billing }));
    app.use("/dashboard/api", denyFraming, createDashboardRouter({ dataSource, config }));
    app.use(denyFraming, createDashboardStaticHandler(config.dashboardDir));

    app.use(createServerErrorHandler(logger));
    return app;
}

function createDashboardStaticHandler(dashboardDir: string): RequestHandler {
    const indexPath = path.join(dashboardDir, "index.html");
    if (!existsSync(indexPath)) {
        return (request, response, next) => {
            if (request.method !== "GET" || isServerRoute(request.path)) {
                next();
                return;
            }
            response.status(503).type("text").send(`Dashboard not built. Run "yarn build:web" (looked in ${dashboardDir}).`);
        };
    }

    const serveAssets = express.static(dashboardDir, { index: false, maxAge: "1h" });
    return (request, response, next) => {
        if (request.method !== "GET" || isServerRoute(request.path)) {
            next();
            return;
        }
        serveAssets(request, response, () => response.sendFile(indexPath));
    };
}

function isServerRoute(requestPath: string): boolean {
    return SERVER_ROUTE_PREFIXES.some((prefix) => requestPath === prefix || requestPath.startsWith(`${prefix}/`));
}

const baselineSecurityHeaders: RequestHandler = (_request, response, next) => {
    response.set({ "x-content-type-options": "nosniff", "referrer-policy": "same-origin" });
    next();
};

const denyFraming: RequestHandler = (_request, response, next) => {
    response.set({ "x-frame-options": "DENY", "content-security-policy": "frame-ancestors 'none'" });
    next();
};
