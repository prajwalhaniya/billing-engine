import type { Router } from "express";
import type { DataSource } from "typeorm";
import { z } from "zod";
import { TypeOrmBillingRepository } from "./data-access/TypeOrmBillingRepository.js";
import { createDefaultLogger } from "./defaultLogger.js";
import { BillingService } from "./domain/BillingService.js";
import { createCatalogPlanSource } from "./domain/catalogPlanSource.js";
import { BillingError } from "./domain/errors.js";
import type { BillingHooks, BillingLogger, PlanCatalog } from "./domain/types.js";
import { createCheckoutRouter, type SubscriberResolver } from "./entry-points/http/checkoutRouter.js";
import { createWebhookRouter } from "./entry-points/http/webhookRouter.js";
import type { PaymentProvider } from "./providers/PaymentProvider.js";

export interface BillingEngineOptions {
    dataSource: DataSource;
    providers: PaymentProvider[];
    plans: PlanCatalog;
    resolveSubscriber: SubscriberResolver;
    hooks?: BillingHooks;
    logger?: BillingLogger;
    captureAuthorizedPayments?: boolean;
}

export interface BillingEngine {
    service: BillingService;
    checkoutRouter: Router;
    webhookRouter: Router;
}

const PlanCatalogSchema = z.record(
    z.string().min(1),
    z.object({
        amountMinor: z.number().int().positive(),
        currency: z.string().length(3),
        description: z.string().optional(),
        durationDays: z.number().int().positive().optional(),
    }),
);

export function createBillingEngine(options: BillingEngineOptions): BillingEngine {
    assertValidOptions(options);
    const logger = options.logger ?? createDefaultLogger();

    const service = new BillingService({
        providers: options.providers,
        plans: createCatalogPlanSource(options.plans),
        repository: new TypeOrmBillingRepository(options.dataSource),
        hooks: options.hooks ?? {},
        logger,
        captureAuthorizedPayments: options.captureAuthorizedPayments ?? false,
    });

    return {
        service,
        checkoutRouter: createCheckoutRouter(service, options.resolveSubscriber, logger),
        webhookRouter: createWebhookRouter(service, logger),
    };
}

function assertValidOptions({ providers, plans }: BillingEngineOptions): void {
    if (providers.length === 0) {
        throw new BillingError("invalid_configuration", "createBillingEngine needs at least one payment provider");
    }

    const providerNames = providers.map((provider) => provider.name);
    const hasDuplicateProvider = new Set(providerNames).size !== providerNames.length;
    if (hasDuplicateProvider) {
        throw new BillingError("invalid_configuration", `Provider names must be unique: ${providerNames.join(", ")}`);
    }

    const parsedPlans = PlanCatalogSchema.safeParse(plans);
    if (!parsedPlans.success || Object.keys(plans).length === 0) {
        throw new BillingError(
            "invalid_configuration",
            "Plans must be a non-empty map of { amountMinor: positive integer, currency: 3-letter code, durationDays?: positive integer }",
            { cause: parsedPlans.error },
        );
    }
}
