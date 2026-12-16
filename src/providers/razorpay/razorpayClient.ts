import Razorpay from "razorpay";
import type { RazorpayConfig } from "./razorpayConfig.js";

export interface RazorpayCreateOrderParams {
    amount: number;
    currency: string;
    receipt: string;
    notes: Record<string, string>;
}

export interface RazorpayClient {
    createOrder(params: RazorpayCreateOrderParams): Promise<{ id: string }>;
    capturePayment(paymentId: string, amount: number, currency: string): Promise<void>;
}

export function createRazorpayClient({ keyId, keySecret }: RazorpayConfig): RazorpayClient {
    const razorpay = new Razorpay({ key_id: keyId, key_secret: keySecret });

    return {
        async createOrder(params) {
            return await razorpay.orders.create(params);
        },
        async capturePayment(paymentId, amount, currency) {
            await razorpay.payments.capture(paymentId, amount, currency);
        },
    };
}
