import { IsNull, type DataSource } from "typeorm";
import type { Plan, PlanCatalog, PlanSource } from "../../domain/types.js";
import { PlanEntity } from "../entities/planEntity.js";
import { notFound } from "../errors.js";
import type { BillingInterval } from "../subscriptions/billingPeriods.js";
import { findApp } from "../apps/appService.js";

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export interface PlanInput {
    name: string;
    amountMinor: number;
    currency: string;
    billingInterval: BillingInterval;
    features: string[];
}

export interface PlanChanges extends Partial<PlanInput> {
    isActive?: boolean;
}

export async function listAppPlans(dataSource: DataSource, appId: string): Promise<PlanEntity[]> {
    await findApp(dataSource, appId);
    return await dataSource.getRepository(PlanEntity).find({
        where: { appId, archivedAt: IsNull() },
        order: { amountMinor: "ASC" },
    });
}

export async function listPurchasablePlans(dataSource: DataSource, appId: string): Promise<PlanEntity[]> {
    return await dataSource.getRepository(PlanEntity).find({
        where: { appId, isActive: true, archivedAt: IsNull(), app: { archivedAt: IsNull() } },
        order: { amountMinor: "ASC" },
    });
}

export async function findPurchasablePlan(dataSource: DataSource, appId: string, planId: string): Promise<PlanEntity> {
    const plan = UUID_PATTERN.test(planId)
        ? await dataSource.getRepository(PlanEntity).findOneBy({
              id: planId,
              appId,
              isActive: true,
              archivedAt: IsNull(),
              app: { archivedAt: IsNull() },
          })
        : null;
    if (!plan) {
        throw notFound(`Plan ${planId}`);
    }
    return plan;
}

export async function createPlan(dataSource: DataSource, appId: string, input: PlanInput): Promise<PlanEntity> {
    await findApp(dataSource, appId);
    const plans = dataSource.getRepository(PlanEntity);
    return await plans.save(plans.create({ ...input, appId }));
}

export async function updatePlan(dataSource: DataSource, planId: string, changes: PlanChanges): Promise<PlanEntity> {
    const plan = await findEditablePlan(dataSource, planId);
    return await dataSource.getRepository(PlanEntity).save(Object.assign(plan, changes));
}

export async function archivePlan(dataSource: DataSource, planId: string): Promise<void> {
    const plan = await findEditablePlan(dataSource, planId);
    await dataSource.getRepository(PlanEntity).update({ id: plan.id }, { archivedAt: new Date(), isActive: false });
}

export function createPlanEntitySource(dataSource: DataSource): PlanSource {
    return {
        async findPlan(planId) {
            if (!UUID_PATTERN.test(planId)) {
                return undefined;
            }
            const plan = await dataSource.getRepository(PlanEntity).findOneBy({ id: planId, isActive: true, archivedAt: IsNull() });
            return plan ? toBillingPlan(plan) : undefined;
        },
        async listPlans() {
            const plans = await dataSource.getRepository(PlanEntity).findBy({ isActive: true, archivedAt: IsNull() });
            const catalog: PlanCatalog = {};
            for (const plan of plans) {
                catalog[plan.id] = toBillingPlan(plan);
            }
            return catalog;
        },
    };
}

async function findEditablePlan(dataSource: DataSource, planId: string): Promise<PlanEntity> {
    const plan = UUID_PATTERN.test(planId)
        ? await dataSource.getRepository(PlanEntity).findOneBy({ id: planId, archivedAt: IsNull() })
        : null;
    if (!plan) {
        throw notFound(`Plan ${planId}`);
    }
    return plan;
}

function toBillingPlan(plan: PlanEntity): Plan {
    return {
        appId: plan.appId,
        amountMinor: plan.amountMinor,
        currency: plan.currency,
        description: plan.name,
    };
}
