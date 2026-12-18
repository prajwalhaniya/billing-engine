import type { DataSource } from "typeorm";
import { InvoiceSettingsEntity } from "../entities/invoiceSettingsEntity.js";

const SETTINGS_ROW_ID = 1;

export type InvoiceSettingsInput = Partial<Omit<InvoiceSettingsEntity, "id" | "updatedAt">>;

export async function readInvoiceSettings(dataSource: DataSource): Promise<InvoiceSettingsEntity | null> {
    return await dataSource.getRepository(InvoiceSettingsEntity).findOneBy({ id: SETTINGS_ROW_ID });
}

export async function saveInvoiceSettings(dataSource: DataSource, input: InvoiceSettingsInput): Promise<InvoiceSettingsEntity> {
    const settings = dataSource.getRepository(InvoiceSettingsEntity);
    await settings.upsert({ ...input, id: SETTINGS_ROW_ID }, ["id"]);
    return await settings.findOneByOrFail({ id: SETTINGS_ROW_ID });
}
