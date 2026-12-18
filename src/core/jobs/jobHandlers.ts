import type { DataSource } from "typeorm";
import { z } from "zod";
import { BillingOrder } from "../../data-access/entities/billingOrderEntity.js";
import type { BillingLogger } from "../../domain/types.js";
import { APP_WEBHOOK_SIGNATURE_HEADER, signAppWebhook } from "../appWebhookSignature.js";
import { AppEntity } from "../entities/appEntity.js";
import { PlanEntity } from "../entities/planEntity.js";
import { readInvoiceSettings } from "../invoices/invoiceSettingsService.js";
import { invoiceNumber, renderInvoiceHtml } from "../invoices/renderInvoiceHtml.js";
import type { Mailer } from "../mail/mailer.js";
import type { JobType } from "./jobQueue.js";

export type JobHandler = (payload: unknown) => Promise<void>;

export interface JobHandlerDependencies {
    dataSource: DataSource;
    mailer: Mailer | null;
    logger: BillingLogger;
    callbackTimeoutMs?: number;
}

const DEFAULT_CALLBACK_TIMEOUT_MS = 10_000;

const InvoiceEmailPayload = z.object({ orderId: z.uuid() });

const AppWebhookPayload = z.object({
    appId: z.uuid(),
    event: z.object({ id: z.string(), type: z.string(), createdAt: z.string(), data: z.record(z.string(), z.unknown()) }),
});
type AppWebhookPayload = z.infer<typeof AppWebhookPayload>;

export function createJobHandlers(dependencies: JobHandlerDependencies): Record<JobType, JobHandler> {
    return {
        send_invoice_email: (payload) => sendInvoiceEmail(dependencies, InvoiceEmailPayload.parse(payload).orderId),
        deliver_app_webhook: (payload) => deliverAppWebhook(dependencies, AppWebhookPayload.parse(payload)),
    };
}

async function sendInvoiceEmail({ dataSource, mailer, logger }: JobHandlerDependencies, orderId: string): Promise<void> {
    const order = await dataSource.getRepository(BillingOrder).findOneByOrFail({ id: orderId });
    if (!mailer || !order.subscriberEmail || !order.appId) {
        logger.info("invoice email skipped", { orderId, reason: mailer ? "order has no email or app" : "SMTP not configured" });
        return;
    }

    const [plan, app, settings] = await Promise.all([
        dataSource.getRepository(PlanEntity).findOneByOrFail({ id: order.planId }),
        dataSource.getRepository(AppEntity).findOneByOrFail({ id: order.appId }),
        readInvoiceSettings(dataSource),
    ]);

    await mailer.send({
        to: order.subscriberEmail,
        subject: `${app.name}: invoice ${invoiceNumber(order)}`,
        html: renderInvoiceHtml({ order, plan, app, settings }),
    });
    logger.info("invoice email sent", { orderId });
}

async function deliverAppWebhook(
    { dataSource, logger, callbackTimeoutMs = DEFAULT_CALLBACK_TIMEOUT_MS }: JobHandlerDependencies,
    { appId, event }: AppWebhookPayload,
): Promise<void> {
    const app = await dataSource.getRepository(AppEntity).findOneByOrFail({ id: appId });
    if (!app.callbackUrl) {
        logger.info("app webhook skipped", { appId, eventId: event.id, reason: "app has no callback URL" });
        return;
    }

    const rawBody = JSON.stringify(event);
    const signature = signAppWebhook(rawBody, app.webhookSecret, Math.floor(Date.now() / 1000));
    const response = await fetch(app.callbackUrl, {
        method: "POST",
        headers: { "content-type": "application/json", [APP_WEBHOOK_SIGNATURE_HEADER]: signature },
        body: rawBody,
        signal: AbortSignal.timeout(callbackTimeoutMs),
    });

    if (!response.ok) {
        throw new Error(`Callback ${app.callbackUrl} answered ${response.status} for ${event.type} ${event.id}`);
    }
    logger.info("app webhook delivered", { appId, eventId: event.id, type: event.type });
}
