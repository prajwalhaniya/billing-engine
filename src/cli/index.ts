#!/usr/bin/env node
import { existsSync } from "node:fs";
import { appendFile, mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { parseArgs } from "node:util";
import { CREATE_BILLING_TABLES_SQL } from "../data-access/schema.js";
import { renderBillingModule } from "./billingModuleTemplate.js";
import { PROVIDER_SCAFFOLDS, type ProviderScaffold } from "./providerScaffolds.js";

const USAGE = `Usage:
  billing-engine init [--provider razorpay] [--out src/billing] [--data-source ../dal/dataSource.js] [--force]
  billing-engine sql`;

async function main(): Promise<void> {
    const { positionals, values } = parseArgs({
        allowPositionals: true,
        options: {
            provider: { type: "string", default: "razorpay" },
            out: { type: "string", default: "src/billing" },
            "data-source": { type: "string", default: "../dal/dataSource.js" },
            force: { type: "boolean", default: false },
        },
    });

    const [command] = positionals;
    if (command === "sql") {
        process.stdout.write(`${CREATE_BILLING_TABLES_SQL}\n`);
        return;
    }
    if (command === "init") {
        await initProject({
            scaffold: findScaffold(values.provider),
            outputDirectory: path.resolve(values.out),
            dataSourceImportPath: values["data-source"],
            overwrite: values.force,
        });
        return;
    }

    console.error(USAGE);
    process.exitCode = 1;
}

interface InitOptions {
    scaffold: ProviderScaffold;
    outputDirectory: string;
    dataSourceImportPath: string;
    overwrite: boolean;
}

async function initProject({ scaffold, outputDirectory, dataSourceImportPath, overwrite }: InitOptions) {
    await mkdir(outputDirectory, { recursive: true });

    const modulePath = path.join(outputDirectory, "billing.ts");
    const sqlPath = path.join(outputDirectory, "billing-tables.sql");
    await writeUnlessExists(modulePath, renderBillingModule({ scaffold, dataSourceImportPath }), overwrite);
    await writeUnlessExists(sqlPath, `${CREATE_BILLING_TABLES_SQL}\n`, overwrite);
    const addedEnvKeys = await appendMissingEnvKeys(path.resolve(".env.example"), scaffold.envKeys);

    console.log(`
Billing scaffolded.

  ${path.relative(".", modulePath)}   engine wiring: set plans and onPaymentSucceeded
  ${path.relative(".", sqlPath)}   run once: psql "$DATABASE_URL" -f ${path.relative(".", sqlPath)}
  .env.example   ${addedEnvKeys.length > 0 ? `added ${addedEnvKeys.join(", ")}` : "already had every key"}

Then in your server:
  1. Add ...billingEntities to your DataSource entities (import { billingEntities } from "billing-engine").
  2. app.use("/webhooks", billing.webhookRouter);         // before express.json()
  3. app.use("/api/billing", authMiddleware, billing.checkoutRouter);
`);
}

function findScaffold(providerName: string): ProviderScaffold {
    const scaffold = PROVIDER_SCAFFOLDS[providerName];
    if (!scaffold) {
        const knownProviders = Object.keys(PROVIDER_SCAFFOLDS).join(", ");
        throw new Error(`Unknown provider "${providerName}". Known providers: ${knownProviders}`);
    }
    return scaffold;
}

async function writeUnlessExists(filePath: string, contents: string, overwrite: boolean): Promise<void> {
    if (existsSync(filePath) && !overwrite) {
        console.log(`skipped ${filePath} (exists, pass --force to overwrite)`);
        return;
    }
    await writeFile(filePath, contents);
}

async function appendMissingEnvKeys(envExamplePath: string, envKeys: string[]): Promise<string[]> {
    const existingContents = existsSync(envExamplePath) ? await readFile(envExamplePath, "utf8") : "";
    const definedKeys = new Set(existingContents.split("\n").map((line) => line.split("=")[0].trim()));
    const missingKeys = envKeys.filter((key) => !definedKeys.has(key));

    if (missingKeys.length > 0) {
        const separator = existingContents.length > 0 && !existingContents.endsWith("\n") ? "\n" : "";
        await appendFile(envExamplePath, `${separator}${missingKeys.map((key) => `${key}=`).join("\n")}\n`);
    }
    return missingKeys;
}

main().catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
});
