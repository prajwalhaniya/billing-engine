import type { DataSource } from "typeorm";
import type { BillingLogger } from "../../domain/types.js";
import type { JobHandler } from "./jobHandlers.js";
import { claimDueJobs, markJobAttemptFailed, markJobCompleted, MAX_JOB_ATTEMPTS, type ClaimedJob, type JobType } from "./jobQueue.js";

const JOBS_PER_BATCH = 10;
const DEFAULT_POLL_INTERVAL_MS = 2000;

export interface JobWorkerOptions {
    dataSource: DataSource;
    handlers: Record<JobType, JobHandler>;
    logger: BillingLogger;
    pollIntervalMs?: number;
}

export interface JobWorker {
    runDueJobs(): Promise<number>;
    stop(): Promise<void>;
}

export function startJobWorker(options: JobWorkerOptions): JobWorker {
    const { logger, pollIntervalMs = DEFAULT_POLL_INTERVAL_MS } = options;
    let isStopped = false;
    let currentRun: Promise<unknown> = Promise.resolve();
    let pollTimer: NodeJS.Timeout | undefined;

    const runDueJobs = () => processDueJobs(options);

    const scheduleNextPoll = () => {
        if (isStopped) {
            return;
        }
        pollTimer = setTimeout(() => {
            currentRun = runDueJobs()
                .catch((error: unknown) => logger.error("job worker poll failed", { error: String(error) }))
                .finally(scheduleNextPoll);
        }, pollIntervalMs);
    };
    scheduleNextPoll();

    return {
        runDueJobs,
        async stop() {
            isStopped = true;
            clearTimeout(pollTimer);
            await currentRun;
        },
    };
}

async function processDueJobs({ dataSource, handlers, logger }: JobWorkerOptions): Promise<number> {
    const jobs = await claimDueJobs(dataSource, JOBS_PER_BATCH);
    for (const job of jobs) {
        await runJob(dataSource, handlers, logger, job);
    }
    return jobs.length;
}

async function runJob(
    dataSource: DataSource,
    handlers: Record<JobType, JobHandler>,
    logger: BillingLogger,
    job: ClaimedJob,
): Promise<void> {
    try {
        await handlers[job.type](job.payload);
        await markJobCompleted(dataSource, job.id);
    } catch (error) {
        const willRetry = job.attempts < MAX_JOB_ATTEMPTS;
        logger.error("job attempt failed", {
            jobId: job.id,
            type: job.type,
            attempts: job.attempts,
            willRetry,
            error: error instanceof Error ? error.message : String(error),
        });
        await markJobAttemptFailed(dataSource, job, error);
    }
}
