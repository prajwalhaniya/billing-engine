import type { DataSource } from "typeorm";
import { HubInvoiceSettings } from "../entities.js";

const SETTINGS_ROW_ID = 1;

export type InvoiceSettingsInput = Partial<Omit<HubInvoiceSettings, "id" | "updatedAt">>;

export async function readInvoiceSettings(dataSource: DataSource): Promise<HubInvoiceSettings | null> {
    return await dataSource.getRepository(HubInvoiceSettings).findOneBy({ id: SETTINGS_ROW_ID });
}

export async function saveInvoiceSettings(dataSource: DataSource, input: InvoiceSettingsInput): Promise<HubInvoiceSettings> {
    const settings = dataSource.getRepository(HubInvoiceSettings);
    await settings.upsert({ ...input, id: SETTINGS_ROW_ID }, ["id"]);
    return await settings.findOneByOrFail({ id: SETTINGS_ROW_ID });
}
