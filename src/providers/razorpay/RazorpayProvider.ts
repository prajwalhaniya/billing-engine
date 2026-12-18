import { BillingError } from "../../domain/errors.js";
import type {
    CapturePaymentRequest,
    PaymentProvider,
    ProviderOrder,
    ProviderOrderRequest,
    ProviderWebhookEvent,
    WebhookRequest,
} from "../PaymentProvider.js";
import { createRazorpayClient, type RazorpayClient } from "./razorpayClient.js";
import { readRazorpayConfigFromEnv, type RazorpayConfig } from "./razorpayConfig.js";
import { parseRazorpayWebhook, verifyRazorpaySignature } from "./razorpayWebhook.js";

export class RazorpayProvider implements PaymentProvider {
    readonly name = "razorpay";

    static fromEnv(): RazorpayProvider {
        return new RazorpayProvider(readRazorpayConfigFromEnv());
    }

    constructor(
        private readonly config: RazorpayConfig,
        private readonly client: RazorpayClient = createRazorpayClient(config),
    ) {}

    async createOrder({ amountMinor, currency, receipt, notes, subscriber }: ProviderOrderRequest): Promise<ProviderOrder> {
        const razorpayOrder = await this.callRazorpay(`create order ${receipt}`, () =>
            this.client.createOrder({ amount: amountMinor, currency, receipt, notes }),
        );

        return {
            providerOrderId: razorpayOrder.id,
            checkoutParams: {
                key: this.config.keyId,
                order_id: razorpayOrder.id,
                amount: amountMinor,
                currency,
                prefill: {
                    email: subscriber.email,
                    ...(subscriber.name ? { name: subscriber.name } : {}),
                    ...(subscriber.phone ? { contact: subscriber.phone } : {}),
                },
            },
        };
    }

    verifyAndParseWebhook({ rawBody, headers }: WebhookRequest): ProviderWebhookEvent {
        verifyRazorpaySignature(rawBody, headers, this.config.webhookSecret);
        return parseRazorpayWebhook(rawBody, headers);
    }

    async capturePayment({ providerPaymentId, amountMinor, currency }: CapturePaymentRequest): Promise<void> {
        await this.callRazorpay(`capture payment ${providerPaymentId}`, () =>
            this.client.capturePayment(providerPaymentId, amountMinor, currency),
        );
    }

    private async callRazorpay<T>(action: string, request: () => Promise<T>): Promise<T> {
        try {
            return await request();
        } catch (error) {
            throw new BillingError("provider_request_failed", `Razorpay failed to ${action}`, { cause: error });
        }
    }
}
