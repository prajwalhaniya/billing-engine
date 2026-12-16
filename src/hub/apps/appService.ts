import { randomBytes } from "node:crypto";
import { IsNull, type DataSource } from "typeorm";
import { HubApiKey, HubApp } from "../entities.js";
import { notFound } from "../errors.js";
import { generateApiKey, isMatchingSecret, parseApiKey } from "./apiKeyTokens.js";

const LAST_USED_REFRESH_INTERVAL_MS = 60 * 1000;

export interface AppInput {
    name: string;
    domain: string;
    callbackUrl: string | null;
}

export interface AppChanges extends Partial<AppInput> {
    pricingHeadline?: string | null;
    pricingSubtitle?: string | null;
}

export interface ApiKeySummary {
    keyId: string;
    createdAt: Date;
    lastUsedAt: Date | null;
}

export async function listApps(dataSource: DataSource): Promise<HubApp[]> {
    return await dataSource.getRepository(HubApp).find({ where: { archivedAt: IsNull() }, order: { createdAt: "ASC" } });
}

export async function findApp(dataSource: DataSource, appId: string): Promise<HubApp> {
    const app = await dataSource.getRepository(HubApp).findOneBy({ id: appId, archivedAt: IsNull() });
    if (!app) {
        throw notFound(`App ${appId}`);
    }
    return app;
}

export async function createApp(dataSource: DataSource, input: AppInput): Promise<HubApp> {
    const apps = dataSource.getRepository(HubApp);
    const webhookSecret = `whsec_${randomBytes(24).toString("hex")}`;
    return await apps.save(apps.create({ ...input, webhookSecret }));
}

export async function updateApp(dataSource: DataSource, appId: string, changes: AppChanges): Promise<HubApp> {
    const app = await findApp(dataSource, appId);
    return await dataSource.getRepository(HubApp).save(Object.assign(app, changes));
}

export async function archiveApp(dataSource: DataSource, appId: string): Promise<void> {
    const app = await findApp(dataSource, appId);
    await dataSource.transaction(async (transaction) => {
        await transaction.update(HubApp, { id: app.id }, { archivedAt: new Date() });
        await transaction.update(HubApiKey, { appId: app.id, revokedAt: IsNull() }, { revokedAt: new Date() });
    });
}

export async function findActiveApiKey(dataSource: DataSource, appId: string): Promise<ApiKeySummary | null> {
    const apiKey = await dataSource.getRepository(HubApiKey).findOneBy({ appId, revokedAt: IsNull() });
    return apiKey ? { keyId: apiKey.keyId, createdAt: apiKey.createdAt, lastUsedAt: apiKey.lastUsedAt } : null;
}

export async function rotateApiKey(dataSource: DataSource, appId: string): Promise<string> {
    const app = await findApp(dataSource, appId);
    const generated = generateApiKey();

    await dataSource.transaction(async (transaction) => {
        await transaction.update(HubApiKey, { appId: app.id, revokedAt: IsNull() }, { revokedAt: new Date() });
        await transaction.insert(HubApiKey, { appId: app.id, keyId: generated.keyId, secretHash: generated.secretHash });
    });
    return generated.fullKey;
}

export async function authenticateApiKey(dataSource: DataSource, rawKey: string): Promise<HubApp | null> {
    const parsedKey = parseApiKey(rawKey);
    if (!parsedKey) {
        return null;
    }

    const apiKey = await dataSource.getRepository(HubApiKey).findOne({
        where: { keyId: parsedKey.keyId, revokedAt: IsNull() },
        relations: { app: true },
    });
    if (!apiKey?.app || apiKey.app.archivedAt || !isMatchingSecret(parsedKey.secret, apiKey.secretHash)) {
        return null;
    }

    await recordApiKeyUse(dataSource, apiKey);
    return apiKey.app;
}

async function recordApiKeyUse(dataSource: DataSource, apiKey: HubApiKey): Promise<void> {
    const now = new Date();
    const isRecentlyRecorded = apiKey.lastUsedAt && now.getTime() - apiKey.lastUsedAt.getTime() < LAST_USED_REFRESH_INTERVAL_MS;
    if (!isRecentlyRecorded) {
        await dataSource.getRepository(HubApiKey).update({ id: apiKey.id }, { lastUsedAt: now });
    }
}
