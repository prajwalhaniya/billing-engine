import { randomUUID } from "node:crypto";
import type { EntityManager } from "typeorm";
import { enqueueJob } from "./jobs/jobQueue.js";

export type AppEventType =
    | "subscription.activated"
    | "subscription.granted"
    | "subscription.cancelled"
    | "payment.failed"
    | "payment.refunded";

export interface AppEvent {
    id: string;
    type: AppEventType;
    createdAt: string;
    data: Record<string, unknown>;
}

export interface AppWebhookJobPayload {
    appId: string;
    event: AppEvent;
}

export async function enqueueAppEvent(
    transaction: EntityManager,
    appId: string,
    type: AppEventType,
    data: Record<string, unknown>,
): Promise<void> {
    const event: AppEvent = { id: `evt_${randomUUID()}`, type, createdAt: new Date().toISOString(), data };
    const payload: AppWebhookJobPayload = { appId, event };
    await enqueueJob(transaction, "deliver_app_webhook", payload);
}
