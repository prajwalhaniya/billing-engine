import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { generateApiKey, isMatchingSecret, parseApiKey } from "../../src/core/apps/apiKeyTokens.js";
import { signAppWebhook, verifyAppWebhook } from "../../src/core/appWebhookSignature.js";
import { hashPassword, verifyPassword } from "../../src/core/auth/passwords.js";
import { escapeHtml, serializeForInlineScript } from "../../src/core/pages/html.js";

describe("passwords", () => {
    it("when the password matches, verifies it", async () => {
        const storedHash = await hashPassword("correct horse battery");

        assert.equal(await verifyPassword("correct horse battery", storedHash), true);
    });

    it("when the password differs, rejects it", async () => {
        const storedHash = await hashPassword("correct horse battery");

        assert.equal(await verifyPassword("correct horse battery!", storedHash), false);
    });

    it("when hashing the same password twice, uses a different salt each time", async () => {
        assert.notEqual(await hashPassword("same password"), await hashPassword("same password"));
    });

    it("when the stored hash is malformed, rejects instead of throwing", async () => {
        assert.equal(await verifyPassword("anything", "not-a-hash"), false);
    });
});

describe("API keys", () => {
    it("when a generated key is parsed, its secret matches the stored hash", () => {
        const generated = generateApiKey();
        const parsed = parseApiKey(generated.fullKey);

        assert.equal(parsed?.keyId, generated.keyId);
        assert.equal(isMatchingSecret(parsed!.secret, generated.secretHash), true);
    });

    it("when the secret part is changed, it no longer matches", () => {
        const generated = generateApiKey();
        const parsed = parseApiKey(generated.fullKey)!;
        const otherSecret = parsed.secret.replace(/^./, parsed.secret[0] === "a" ? "b" : "a");

        assert.equal(isMatchingSecret(otherSecret, generated.secretHash), false);
    });

    it("when the key has the wrong shape, parsing returns null", () => {
        assert.equal(parseApiKey("ak_live_1234_abcd"), null);
        assert.equal(parseApiKey(""), null);
    });
});

describe("app webhook signatures", () => {
    const secret = "whsec_test";
    const rawBody = JSON.stringify({ id: "evt_1", type: "subscription.activated" });
    const signedAt = new Date("2026-12-16T10:00:00Z");
    const signatureHeader = signAppWebhook(rawBody, secret, signedAt.getTime() / 1000);

    it("when the body and secret match within the tolerance, verifies", () => {
        assert.equal(verifyAppWebhook({ rawBody, signatureHeader, secret, now: signedAt }), true);
    });

    it("when the body was changed, rejects", () => {
        assert.equal(verifyAppWebhook({ rawBody: rawBody.replace("evt_1", "evt_2"), signatureHeader, secret, now: signedAt }), false);
    });

    it("when the signature is older than the tolerance, rejects as a possible replay", () => {
        const tenMinutesLater = new Date(signedAt.getTime() + 10 * 60 * 1000);

        assert.equal(verifyAppWebhook({ rawBody, signatureHeader, secret, now: tenMinutesLater }), false);
    });

    it("when the header is missing, rejects", () => {
        assert.equal(verifyAppWebhook({ rawBody, signatureHeader: undefined, secret, now: signedAt }), false);
    });
});

describe("HTML output", () => {
    it("when text contains markup, escapes it", () => {
        assert.equal(escapeHtml(`<script>alert("x")</script>`), "&lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt;");
    });

    it("when inline script data contains a closing script tag, cannot break out of the script element", () => {
        const serialized = serializeForInlineScript({ appName: "</script><script>alert(1)</script>" });

        assert.equal(serialized.includes("</script>"), false);
        assert.deepEqual(JSON.parse(serialized), { appName: "</script><script>alert(1)</script>" });
    });
});
