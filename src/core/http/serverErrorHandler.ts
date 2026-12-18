import type { ErrorRequestHandler } from "express";
import { ZodError } from "zod";
import { BillingError } from "../../domain/errors.js";
import type { BillingLogger } from "../../domain/types.js";
import { ServerError } from "../errors.js";

export function createServerErrorHandler(logger: BillingLogger): ErrorRequestHandler {
    return (error, request, response, _next) => {
        if (error instanceof ZodError) {
            response.status(400).json({ error: { code: "invalid_request", message: describeIssues(error), issues: error.issues } });
            return;
        }
        if (error instanceof ServerError || error instanceof BillingError) {
            if (error.httpStatus >= 500) {
                logger.error("request failed", { path: request.path, code: error.code, message: error.message });
            }
            response.status(error.httpStatus).json({ error: { code: error.code, message: error.message } });
            return;
        }
        if (isClientError(error)) {
            response.status(error.status).json({ error: { code: "invalid_request", message: error.message } });
            return;
        }

        logger.error("unexpected error", { path: request.path, error: error instanceof Error ? error.stack : String(error) });
        response.status(500).json({ error: { code: "internal_error", message: "Something went wrong" } });
    };
}

function describeIssues(error: ZodError): string {
    return error.issues.map((issue) => `${issue.path.join(".") || "body"}: ${issue.message}`).join("; ");
}

function isClientError(error: unknown): error is { status: number; message: string } {
    const status = (error as { status?: unknown })?.status;
    return typeof status === "number" && status >= 400 && status < 500;
}
