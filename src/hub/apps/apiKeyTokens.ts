import { createHash, randomBytes, timingSafeEqual } from "node:crypto";

const API_KEY_PATTERN = /^sk_([0-9a-f]{12})_([0-9a-f]{48})$/;

export interface GeneratedApiKey {
    keyId: string;
    secretHash: string;
    fullKey: string;
}

export interface ParsedApiKey {
    keyId: string;
    secret: string;
}

export function generateApiKey(): GeneratedApiKey {
    const keyId = randomBytes(6).toString("hex");
    const secret = randomBytes(24).toString("hex");
    return { keyId, secretHash: hashApiKeySecret(secret), fullKey: `sk_${keyId}_${secret}` };
}

export function parseApiKey(rawKey: string): ParsedApiKey | null {
    const match = API_KEY_PATTERN.exec(rawKey.trim());
    if (!match) {
        return null;
    }
    return { keyId: match[1], secret: match[2] };
}

export function isMatchingSecret(secret: string, storedHash: string): boolean {
    const candidate = Buffer.from(hashApiKeySecret(secret), "hex");
    const expected = Buffer.from(storedHash, "hex");
    return candidate.length === expected.length && timingSafeEqual(candidate, expected);
}

function hashApiKeySecret(secret: string): string {
    return createHash("sha256").update(secret).digest("hex");
}
