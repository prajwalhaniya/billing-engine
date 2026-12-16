import { createHmac, timingSafeEqual } from "node:crypto";

export const APP_WEBHOOK_SIGNATURE_HEADER = "x-billing-signature";

const DEFAULT_TOLERANCE_SECONDS = 5 * 60;
const SIGNATURE_HEADER_PATTERN = /^t=(\d+),v1=([0-9a-f]{64})$/;

export function signAppWebhook(rawBody: string, secret: string, timestampSeconds: number): string {
    return `t=${timestampSeconds},v1=${computeSignature(rawBody, secret, timestampSeconds)}`;
}

export interface AppWebhookVerification {
    rawBody: string | Buffer;
    signatureHeader: string | undefined;
    secret: string;
    toleranceSeconds?: number;
    now?: Date;
}

export function verifyAppWebhook({
    rawBody,
    signatureHeader,
    secret,
    toleranceSeconds = DEFAULT_TOLERANCE_SECONDS,
    now = new Date(),
}: AppWebhookVerification): boolean {
    const match = SIGNATURE_HEADER_PATTERN.exec(signatureHeader ?? "");
    if (!match) {
        return false;
    }

    const timestampSeconds = Number(match[1]);
    const ageSeconds = Math.abs(now.getTime() / 1000 - timestampSeconds);
    if (ageSeconds > toleranceSeconds) {
        return false;
    }

    const expected = Buffer.from(computeSignature(rawBody.toString(), secret, timestampSeconds), "hex");
    const received = Buffer.from(match[2], "hex");
    return expected.length === received.length && timingSafeEqual(expected, received);
}

function computeSignature(rawBody: string, secret: string, timestampSeconds: number): string {
    return createHmac("sha256", secret).update(`${timestampSeconds}.${rawBody}`).digest("hex");
}
