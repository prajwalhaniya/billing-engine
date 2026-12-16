import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import type { IncomingHttpHeaders } from "node:http";
import { z } from "zod";
import { BillingError } from "../../domain/errors.js";
import type { BillingEventType } from "../../domain/types.js";
import type { ProviderWebhookEvent } from "../PaymentProvider.js";

const SIGNATURE_HEADER = "x-razorpay-signature";
const EVENT_ID_HEADER = "x-razorpay-event-id";

const EVENT_TYPE_BY_RAZORPAY_EVENT: Record<string, BillingEventType> = {
    "payment.authorized": "payment.authorized",
    "payment.captured": "payment.succeeded",
    "order.paid": "payment.succeeded",
    "payment.failed": "payment.failed",
    "refund.processed": "payment.refunded",
};

const PaymentEntity = z.object({
    id: z.string(),
    order_id: z.string().nullish(),
    amount: z.number(),
    currency: z.string(),
});

const RefundEntity = z.object({
    id: z.string(),
    payment_id: z.string(),
    amount: z.number(),
    currency: z.string(),
});

const JsonObject = z.record(z.string(), z.unknown());

const RazorpayWebhookBody = z.object({
    event: z.string(),
    payload: z.object({
        payment: z.object({ entity: PaymentEntity }).optional(),
        refund: z.object({ entity: RefundEntity }).optional(),
    }),
});

export function verifyRazorpaySignature(rawBody: Buffer, headers: IncomingHttpHeaders, webhookSecret: string): void {
    const receivedSignature = headers[SIGNATURE_HEADER];
    if (typeof receivedSignature !== "string") {
        throw new BillingError("invalid_webhook_signature", `Missing ${SIGNATURE_HEADER} header`);
    }

    const expectedSignature = createHmac("sha256", webhookSecret).update(rawBody).digest("hex");
    if (!isSameSignature(receivedSignature, expectedSignature)) {
        throw new BillingError("invalid_webhook_signature", "Razorpay webhook signature does not match");
    }
}

export function parseRazorpayWebhook(rawBody: Buffer, headers: IncomingHttpHeaders): ProviderWebhookEvent {
    const payload = parseJsonObject(rawBody);
    const parsed = RazorpayWebhookBody.safeParse(payload);
    if (!parsed.success) {
        throw new BillingError("invalid_webhook_payload", "Razorpay webhook body has an unexpected shape", {
            cause: parsed.error,
        });
    }

    const body = parsed.data;
    const payment = body.payload.payment?.entity;
    const refund = body.payload.refund?.entity;
    const amountSource = refund ?? payment;

    return {
        providerEventId: readEventId(headers, rawBody),
        providerEventName: body.event,
        type: EVENT_TYPE_BY_RAZORPAY_EVENT[body.event] ?? "ignored",
        providerOrderId: payment?.order_id ?? null,
        providerPaymentId: payment?.id ?? refund?.payment_id ?? null,
        amountMinor: amountSource?.amount ?? null,
        currency: amountSource?.currency ?? null,
        payload,
    };
}

function isSameSignature(received: string, expected: string): boolean {
    const receivedBytes = Buffer.from(received, "utf8");
    const expectedBytes = Buffer.from(expected, "utf8");
    return receivedBytes.length === expectedBytes.length && timingSafeEqual(receivedBytes, expectedBytes);
}

function parseJsonObject(rawBody: Buffer): Record<string, unknown> {
    let parsedJson: unknown;
    try {
        parsedJson = JSON.parse(rawBody.toString("utf8"));
    } catch (error) {
        throw new BillingError("invalid_webhook_payload", "Razorpay webhook body is not valid JSON", { cause: error });
    }

    const jsonObject = JsonObject.safeParse(parsedJson);
    if (!jsonObject.success) {
        throw new BillingError("invalid_webhook_payload", "Razorpay webhook body is not a JSON object");
    }
    return jsonObject.data;
}

function readEventId(headers: IncomingHttpHeaders, rawBody: Buffer): string {
    const eventId = headers[EVENT_ID_HEADER];
    if (typeof eventId === "string" && eventId.length > 0) {
        return eventId;
    }
    return createHash("sha256").update(rawBody).digest("hex");
}
