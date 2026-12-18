import { DataSource } from "typeorm";
import { billingEntities } from "../data-access/entities/index.js";
import { billingMigrations } from "../data-access/schema.js";
import { TypeOrmBillingRepository } from "../data-access/TypeOrmBillingRepository.js";
import { BillingService } from "../domain/BillingService.js";
import type { BillingLogger } from "../domain/types.js";
import type { PaymentProvider } from "../providers/PaymentProvider.js";
import { serverEntities } from "./entities/index.js";
import { createPaymentHooks } from "./payments/paymentHooks.js";
import { createPlanEntitySource } from "./plans/planService.js";
import { CreateCoreTables1766102400000 } from "./schema.js";
import { subscriptionPaymentListener } from "./subscriptions/paymentListener.js";

export const serverMigrations = [...billingMigrations, CreateCoreTables1766102400000];

export function createServerDataSource(databaseUrl: string): DataSource {
    return new DataSource({
        type: "postgres",
        url: databaseUrl,
        entities: [...billingEntities, ...serverEntities],
        migrations: serverMigrations,
        migrationsTransactionMode: "each",
        synchronize: false,
        logging: false,
    });
}

export interface ServerBillingOptions {
    dataSource: DataSource;
    providers: PaymentProvider[];
    logger: BillingLogger;
    captureAuthorizedPayments: boolean;
}

export function createServerBillingService({ dataSource, providers, logger, captureAuthorizedPayments }: ServerBillingOptions): BillingService {
    return new BillingService({
        providers,
        plans: createPlanEntitySource(dataSource),
        repository: new TypeOrmBillingRepository(dataSource),
        hooks: createPaymentHooks(subscriptionPaymentListener),
        logger,
        captureAuthorizedPayments,
    });
}
