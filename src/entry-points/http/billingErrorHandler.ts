import type { ErrorRequestHandler } from "express";
import { ZodError } from "zod";
import { BillingError } from "../../domain/errors.js";
import type { BillingLogger } from "../../domain/types.js";

export function createBillingErrorHandler(logger: BillingLogger): ErrorRequestHandler {
    return (error, _request, response, next) => {
        if (error instanceof ZodError) {
            response.status(400).json({ error: { code: "invalid_request", issues: error.issues } });
            return;
        }

        if (!(error instanceof BillingError)) {
            next(error);
            return;
        }

        if (error.httpStatus >= 500) {
            logger.error("billing request failed", { code: error.code, message: error.message, cause: error.cause });
        }
        response.status(error.httpStatus).json({ error: { code: error.code, message: error.message } });
    };
}
