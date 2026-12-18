#!/usr/bin/env node
import "reflect-metadata";
import { createDefaultLogger } from "../defaultLogger.js";
import { RazorpayProvider } from "../providers/razorpay/RazorpayProvider.js";
import { loadServerConfig } from "./config.js";
import { createServerApp } from "./http/createServerApp.js";
import { createServerBillingService, createServerDataSource } from "./serverRuntime.js";
import { createJobHandlers } from "./jobs/jobHandlers.js";
import { startJobWorker } from "./jobs/jobWorker.js";
import { createSmtpMailer } from "./mail/mailer.js";

const SHUTDOWN_TIMEOUT_MS = 10_000;

async function main(): Promise<void> {
    const config = loadServerConfig(process.env);
    const logger = createDefaultLogger();

    const dataSource = createServerDataSource(config.databaseUrl);
    await dataSource.initialize();
    const appliedMigrations = await dataSource.runMigrations();
    logger.info("database ready", { appliedMigrations: appliedMigrations.map((migration) => migration.name) });

    const billing = createServerBillingService({
        dataSource,
        providers: [new RazorpayProvider(config.razorpay)],
        logger,
        captureAuthorizedPayments: config.captureAuthorizedPayments,
    });
    const app = createServerApp({ config, dataSource, billing, logger });
    const worker = startJobWorker({
        dataSource,
        logger,
        handlers: createJobHandlers({ dataSource, logger, mailer: config.mail ? createSmtpMailer(config.mail) : null }),
    });

    const server = app.listen(config.port, () => {
        logger.info("billing server listening", { port: config.port, publicUrl: config.publicUrl, emailEnabled: config.mail !== null });
    });

    const shutDown = async (signal: string) => {
        logger.info("shutting down", { signal });
        setTimeout(() => process.exit(1), SHUTDOWN_TIMEOUT_MS).unref();
        server.close();
        await worker.stop();
        await dataSource.destroy();
        process.exit(0);
    };
    process.once("SIGTERM", () => void shutDown("SIGTERM"));
    process.once("SIGINT", () => void shutDown("SIGINT"));
    process.on("unhandledRejection", (reason) => {
        logger.error("unhandled rejection", { reason: reason instanceof Error ? reason.stack : String(reason) });
        process.exit(1);
    });
}

main().catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
});
