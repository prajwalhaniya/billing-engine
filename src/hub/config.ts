import path from "node:path";
import { z } from "zod";
import { readRazorpayConfigFromEnv, type RazorpayConfig } from "../providers/razorpay/razorpayConfig.js";

const HubEnv = z.object({
    DATABASE_URL: z.string().min(1),
    PUBLIC_URL: z.url(),
    SESSION_SECRET: z.string().min(32, "SESSION_SECRET must be at least 32 characters"),
    PORT: z.coerce.number().int().positive().default(3005),
    TRUST_PROXY: z.string().default("loopback, linklocal, uniquelocal"),
    DASHBOARD_DIR: z.string().default("web/dist"),
    RAZORPAY_CAPTURE_AUTHORIZED: z.enum(["true", "false"]).default("false"),
    SMTP_HOST: z.string().optional(),
    SMTP_PORT: z.coerce.number().int().positive().default(587),
    SMTP_USER: z.string().optional(),
    SMTP_PASSWORD: z.string().optional(),
    MAIL_FROM: z.string().optional(),
});

export interface MailConfig {
    host: string;
    port: number;
    user?: string;
    password?: string;
    from: string;
}

export interface HubConfig {
    databaseUrl: string;
    publicUrl: string;
    sessionSecret: string;
    useSecureCookies: boolean;
    port: number;
    trustProxy: string;
    dashboardDir: string;
    captureAuthorizedPayments: boolean;
    razorpay: RazorpayConfig;
    mail: MailConfig | null;
}

export function loadHubConfig(env: NodeJS.ProcessEnv): HubConfig {
    const parsed = HubEnv.safeParse(env);
    if (!parsed.success) {
        const problems = parsed.error.issues.map((issue) => {
            const variableName = issue.path.join(".");
            return env[variableName] === undefined ? `${variableName} is not set` : `${variableName}: ${issue.message}`;
        });
        throw new Error(`Invalid hub configuration:\n  ${problems.join("\n  ")}`);
    }
    const hubEnv = parsed.data;
    const publicUrl = hubEnv.PUBLIC_URL.replace(/\/+$/, "");

    return {
        databaseUrl: hubEnv.DATABASE_URL,
        publicUrl,
        sessionSecret: hubEnv.SESSION_SECRET,
        useSecureCookies: publicUrl.startsWith("https://"),
        port: hubEnv.PORT,
        trustProxy: hubEnv.TRUST_PROXY,
        dashboardDir: path.resolve(hubEnv.DASHBOARD_DIR),
        captureAuthorizedPayments: hubEnv.RAZORPAY_CAPTURE_AUTHORIZED === "true",
        razorpay: readRazorpayConfigFromEnv(env),
        mail: readMailConfig(hubEnv),
    };
}

function readMailConfig(hubEnv: z.infer<typeof HubEnv>): MailConfig | null {
    if (!hubEnv.SMTP_HOST) {
        return null;
    }
    if (!hubEnv.MAIL_FROM) {
        throw new Error("MAIL_FROM is required when SMTP_HOST is set");
    }
    return {
        host: hubEnv.SMTP_HOST,
        port: hubEnv.SMTP_PORT,
        user: hubEnv.SMTP_USER,
        password: hubEnv.SMTP_PASSWORD,
        from: hubEnv.MAIL_FROM,
    };
}
