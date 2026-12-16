import { createLogger, format, transports } from "winston";
import type { BillingLogger } from "./domain/types.js";

export function createDefaultLogger(): BillingLogger {
    return createLogger({
        level: "info",
        defaultMeta: { component: "billing-engine" },
        format: format.combine(format.timestamp(), format.json()),
        transports: [new transports.Console()],
    });
}
