import path from "node:path";
import { z } from "zod";
import { readRazorpayConfigFromEnv, type RazorpayConfig } from "../providers/razorpay/razorpayConfig.js";

const ServerEnv = z.object({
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

export interface ServerConfig {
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

export function loadServerConfig(env: NodeJS.ProcessEnv): ServerConfig {
    const parsed = ServerEnv.safeParse(env);
    if (!parsed.success) {
        const problems = parsed.error.issues.map((issue) => {
            const variableName = issue.path.join(".");
            return env[variableName] === undefined ? `${variableName} is not set` : `${variableName}: ${issue.message}`;
        });
        throw new Error(`Invalid server configuration:\n  ${problems.join("\n  ")}`);
    }
    const serverEnv = parsed.data;
    const publicUrl = serverEnv.PUBLIC_URL.replace(/\/+$/, "");

    return {
        databaseUrl: serverEnv.DATABASE_URL,
        publicUrl,
        sessionSecret: serverEnv.SESSION_SECRET,
        useSecureCookies: publicUrl.startsWith("https://"),
        port: serverEnv.PORT,
        trustProxy: serverEnv.TRUST_PROXY,
        dashboardDir: path.resolve(serverEnv.DASHBOARD_DIR),
        captureAuthorizedPayments: serverEnv.RAZORPAY_CAPTURE_AUTHORIZED === "true",
        razorpay: readRazorpayConfigFromEnv(env),
        mail: readMailConfig(serverEnv),
    };
}

function readMailConfig(serverEnv: z.infer<typeof ServerEnv>): MailConfig | null {
    if (!serverEnv.SMTP_HOST) {
        return null;
    }
    if (!serverEnv.MAIL_FROM) {
        throw new Error("MAIL_FROM is required when SMTP_HOST is set");
    }
    return {
        host: serverEnv.SMTP_HOST,
        port: serverEnv.SMTP_PORT,
        user: serverEnv.SMTP_USER,
        password: serverEnv.SMTP_PASSWORD,
        from: serverEnv.MAIL_FROM,
    };
}
