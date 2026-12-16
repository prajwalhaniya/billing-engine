import type { PlanCatalog, PlanSource } from "./types.js";

export function createCatalogPlanSource(catalog: PlanCatalog): PlanSource {
    return {
        findPlan: async (planId) => (Object.hasOwn(catalog, planId) ? catalog[planId] : undefined),
        listPlans: async () => catalog,
    };
}
