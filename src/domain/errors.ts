export type BillingErrorCode =
    | "unauthenticated"
    | "subscriber_email_required"
    | "unknown_plan"
    | "unknown_provider"
    | "order_not_found"
    | "amount_mismatch"
    | "invalid_webhook_signature"
    | "invalid_webhook_payload"
    | "raw_body_unavailable"
    | "provider_request_failed"
    | "invalid_configuration";

const HTTP_STATUS_BY_CODE: Record<BillingErrorCode, number> = {
    unauthenticated: 401,
    subscriber_email_required: 422,
    unknown_plan: 400,
    unknown_provider: 404,
    order_not_found: 404,
    amount_mismatch: 422,
    invalid_webhook_signature: 400,
    invalid_webhook_payload: 400,
    raw_body_unavailable: 500,
    provider_request_failed: 502,
    invalid_configuration: 500,
};

export class BillingError extends Error {
    readonly code: BillingErrorCode;
    readonly httpStatus: number;

    constructor(code: BillingErrorCode, message: string, options?: ErrorOptions) {
        super(message, options);
        this.name = "BillingError";
        this.code = code;
        this.httpStatus = HTTP_STATUS_BY_CODE[code];
    }
}

export function isBillingError(error: unknown, code?: BillingErrorCode): error is BillingError {
    if (!(error instanceof BillingError)) {
        return false;
    }
    return code === undefined || error.code === code;
}
