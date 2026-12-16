import express, { type Request, type Router } from "express";
import type { BillingService } from "../../domain/BillingService.js";
import { BillingError } from "../../domain/errors.js";
import type { BillingLogger } from "../../domain/types.js";
import { createBillingErrorHandler } from "./billingErrorHandler.js";

const MAX_WEBHOOK_BYTES = "1mb";

type RequestWithRawBody = Request & { rawBody?: string | Buffer };

export function createWebhookRouter(service: BillingService, logger: BillingLogger): Router {
    const router = express.Router();

    router.post("/:provider", express.raw({ type: "*/*", limit: MAX_WEBHOOK_BYTES }), async (request, response) => {
        const outcome = await service.handleWebhook({
            providerName: request.params.provider,
            rawBody: readRawBody(request),
            headers: request.headers,
        });
        response.status(200).json(outcome);
    });

    router.use(createBillingErrorHandler(logger));
    return router;
}

function readRawBody(request: RequestWithRawBody): Buffer {
    if (Buffer.isBuffer(request.body)) {
        return request.body;
    }
    if (request.rawBody !== undefined) {
        return Buffer.from(request.rawBody);
    }
    throw new BillingError(
        "raw_body_unavailable",
        "Webhook body was parsed before billing could verify its signature. " +
            "Mount billing.webhookRouter before express.json(), or keep the raw body on req.rawBody.",
    );
}
