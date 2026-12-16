import type { RequestHandler, Response } from "express";
import type { DataSource } from "typeorm";
import { authenticateApiKey } from "../apps/appService.js";
import { readAdminSession, type AdminSession } from "../auth/adminAuth.js";
import type { HubApp } from "../entities.js";
import { HubError } from "../errors.js";

export const SESSION_COOKIE = "billing_session";

export function requireAdminSession(dataSource: DataSource, sessionSecret: string): RequestHandler {
    return async (request, response, next) => {
        const session = await readAdminSession(dataSource, request.cookies?.[SESSION_COOKIE], sessionSecret);
        if (!session) {
            throw new HubError("unauthenticated", "Sign in to continue");
        }
        response.locals.adminSession = session;
        next();
    };
}

export function requireAppApiKey(dataSource: DataSource): RequestHandler {
    return async (request, response, next) => {
        const rawKey = readBearerToken(request.header("authorization")) ?? request.header("x-api-key");
        const app = rawKey ? await authenticateApiKey(dataSource, rawKey) : null;
        if (!app) {
            throw new HubError("invalid_api_key", "Send a valid app API key as 'Authorization: Bearer sk_...'");
        }
        response.locals.app = app;
        next();
    };
}

export function authenticatedApp(response: Response): HubApp {
    return response.locals.app as HubApp;
}

export function adminSession(response: Response): AdminSession {
    return response.locals.adminSession as AdminSession;
}

function readBearerToken(authorizationHeader: string | undefined): string | undefined {
    const [scheme, token] = authorizationHeader?.split(" ") ?? [];
    return scheme?.toLowerCase() === "bearer" ? token : undefined;
}
