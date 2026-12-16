import { z } from "zod";
import { BillingError } from "../../domain/errors.js";

const RazorpayEnv = z.object({
    RAZORPAY_KEY_ID: z.string().min(1),
    RAZORPAY_KEY_SECRET: z.string().min(1),
    RAZORPAY_WEBHOOK_SECRET: z.string().min(1),
});

export interface RazorpayConfig {
    keyId: string;
    keySecret: string;
    webhookSecret: string;
}

export const RAZORPAY_ENV_KEYS = Object.keys(RazorpayEnv.shape);

export function readRazorpayConfigFromEnv(env: NodeJS.ProcessEnv = process.env): RazorpayConfig {
    const parsed = RazorpayEnv.safeParse(env);
    if (!parsed.success) {
        const missingKeys = parsed.error.issues.map((issue) => issue.path.join("."));
        throw new BillingError(
            "invalid_configuration",
            `Missing Razorpay environment variables: ${missingKeys.join(", ")}`,
        );
    }

    return {
        keyId: parsed.data.RAZORPAY_KEY_ID,
        keySecret: parsed.data.RAZORPAY_KEY_SECRET,
        webhookSecret: parsed.data.RAZORPAY_WEBHOOK_SECRET,
    };
}
