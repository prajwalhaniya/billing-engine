import type { ProviderScaffold } from "./providerScaffolds.js";

export interface BillingModuleTemplateInput {
    scaffold: ProviderScaffold;
    dataSourceImportPath: string;
}

export function renderBillingModule({ scaffold, dataSourceImportPath }: BillingModuleTemplateInput): string {
    return `import { createBillingEngine } from "billing-engine";
${scaffold.importStatement}
import { AppDataSource } from "${dataSourceImportPath}";

export const billing = createBillingEngine({
    dataSource: AppDataSource,
    providers: [${scaffold.providerExpression}],
    plans: {
        pro: { amountMinor: 1499, currency: "INR", description: "Pro plan" },
        premium: { amountMinor: 9999, currency: "INR", description: "Premium plan" },
    },
    resolveCustomerId: (request) => request.user?.userId,
    hooks: {
        async onPaymentSucceeded({ order, transaction }) {
            // Grant access here, e.g. upgrade order.customerId to order.planId using \`transaction\`
            // so the upgrade commits atomically with the order being marked paid.
        },
    },
});
`;
}
