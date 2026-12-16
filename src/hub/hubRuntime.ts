import { DataSource } from "typeorm";
import { billingEntities } from "../data-access/entities.js";
import { billingMigrations } from "../data-access/schema.js";
import { TypeOrmBillingRepository } from "../data-access/TypeOrmBillingRepository.js";
import { BillingService } from "../domain/BillingService.js";
import type { BillingLogger } from "../domain/types.js";
import type { PaymentProvider } from "../providers/PaymentProvider.js";
import { createHubBillingHooks } from "./billingHooks.js";
import { hubEntities } from "./entities.js";
import { createHubPlanSource } from "./plans/planService.js";
import { AddPricingContent1766188800000, CreateHubTables1766102400000 } from "./schema.js";

export const hubMigrations = [...billingMigrations, CreateHubTables1766102400000, AddPricingContent1766188800000];

export function createHubDataSource(databaseUrl: string): DataSource {
    return new DataSource({
        type: "postgres",
        url: databaseUrl,
        entities: [...billingEntities, ...hubEntities],
        migrations: hubMigrations,
        migrationsTransactionMode: "each",
        synchronize: false,
        logging: false,
    });
}

export interface HubBillingOptions {
    dataSource: DataSource;
    providers: PaymentProvider[];
    logger: BillingLogger;
    captureAuthorizedPayments: boolean;
}

export function createHubBillingService({ dataSource, providers, logger, captureAuthorizedPayments }: HubBillingOptions): BillingService {
    return new BillingService({
        providers,
        plans: createHubPlanSource(dataSource),
        repository: new TypeOrmBillingRepository(dataSource),
        hooks: createHubBillingHooks(),
        logger,
        captureAuthorizedPayments,
    });
}
