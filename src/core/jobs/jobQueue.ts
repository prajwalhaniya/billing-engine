import type { DataSource, EntityManager } from "typeorm";
import { JobEntity } from "../entities/jobEntity.js";

export type JobType = "send_invoice_email" | "deliver_app_webhook";

export interface ClaimedJob {
    id: string;
    type: JobType;
    payload: unknown;
    attempts: number;
}

export const MAX_JOB_ATTEMPTS = 8;

const LEASE_DURATION = "5 minutes";
const BASE_RETRY_DELAY_SECONDS = 30;
const MAX_RETRY_DELAY_SECONDS = 6 * 60 * 60;

export async function enqueueJob(transaction: EntityManager, type: JobType, payload: object): Promise<void> {
    await transaction.insert(JobEntity, { type, payload });
}

export async function claimDueJobs(dataSource: DataSource, limit: number): Promise<ClaimedJob[]> {
    const [claimedJobs]: [ClaimedJob[], number] = await dataSource.query(
        `UPDATE jobs
         SET locked_until = now() + interval '${LEASE_DURATION}', attempts = attempts + 1
         WHERE id IN (
             SELECT id FROM jobs
             WHERE completed_at IS NULL
               AND failed_at IS NULL
               AND run_at <= now()
               AND (locked_until IS NULL OR locked_until < now())
             ORDER BY run_at
             LIMIT $1
             FOR UPDATE SKIP LOCKED
         )
         RETURNING id, type, payload, attempts`,
        [limit],
    );
    return claimedJobs;
}

export async function markJobCompleted(dataSource: DataSource, jobId: string): Promise<void> {
    await dataSource.getRepository(JobEntity).update({ id: jobId }, { completedAt: new Date(), lockedUntil: null });
}

export async function markJobAttemptFailed(dataSource: DataSource, job: ClaimedJob, error: unknown): Promise<void> {
    const lastError = error instanceof Error ? error.message : String(error);
    const jobs = dataSource.getRepository(JobEntity);

    if (job.attempts >= MAX_JOB_ATTEMPTS) {
        await jobs.update({ id: job.id }, { failedAt: new Date(), lockedUntil: null, lastError });
        return;
    }
    const retryAt = new Date(Date.now() + retryDelaySeconds(job.attempts) * 1000);
    await jobs.update({ id: job.id }, { runAt: retryAt, lockedUntil: null, lastError });
}

export function retryDelaySeconds(attempts: number): number {
    return Math.min(BASE_RETRY_DELAY_SECONDS * 2 ** (attempts - 1), MAX_RETRY_DELAY_SECONDS);
}
