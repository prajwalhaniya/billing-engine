import type { IncomingHttpHeaders } from "node:http";
import type { BillingSubscriber, BillingEventType } from "../domain/types.js";

export interface ProviderOrderRequest {
    amountMinor: number;
    currency: string;
    receipt: string;
    notes: Record<string, string>;
    subscriber: BillingSubscriber;
}

export interface ProviderOrder {
    providerOrderId: string;
    checkoutParams: Record<string, unknown>;
}

export interface WebhookRequest {
    rawBody: Buffer;
    headers: IncomingHttpHeaders;
}

export interface ProviderWebhookEvent {
    providerEventId: string;
    providerEventName: string;
    type: BillingEventType;
    providerOrderId: string | null;
    providerPaymentId: string | null;
    amountMinor: number | null;
    currency: string | null;
    payload: Record<string, unknown>;
}

export interface CapturePaymentRequest {
    providerPaymentId: string;
    amountMinor: number;
    currency: string;
}

export interface PaymentProvider {
    readonly name: string;
    createOrder(request: ProviderOrderRequest): Promise<ProviderOrder>;
    verifyAndParseWebhook(request: WebhookRequest): ProviderWebhookEvent;
    capturePayment(request: CapturePaymentRequest): Promise<void>;
}
