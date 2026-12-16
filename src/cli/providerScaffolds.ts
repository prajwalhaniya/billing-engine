import { RAZORPAY_ENV_KEYS } from "../providers/razorpay/razorpayConfig.js";

export interface ProviderScaffold {
    envKeys: string[];
    importStatement: string;
    providerExpression: string;
}

export const PROVIDER_SCAFFOLDS: Record<string, ProviderScaffold> = {
    razorpay: {
        envKeys: RAZORPAY_ENV_KEYS,
        importStatement: `import { RazorpayProvider } from "billing-engine/razorpay";`,
        providerExpression: "RazorpayProvider.fromEnv()",
    },
};
