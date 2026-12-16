import type { DataSource } from "typeorm";
import type { HubCustomer } from "../entities.js";

export interface CustomerDetails {
    email: string;
    name?: string;
    phone?: string;
    externalId?: string;
}

interface CustomerRow {
    id: string;
    app_id: string;
    email: string;
    name: string | null;
    phone: string | null;
    external_id: string | null;
    created_at: Date;
    updated_at: Date;
}

export async function upsertCustomer(dataSource: DataSource, appId: string, details: CustomerDetails): Promise<HubCustomer> {
    const [row]: CustomerRow[] = await dataSource.query(
        `INSERT INTO hub_customers (app_id, email, name, phone, external_id)
         VALUES ($1, $2, $3, $4, $5)
         ON CONFLICT (app_id, email) DO UPDATE SET
             name = COALESCE(EXCLUDED.name, hub_customers.name),
             phone = COALESCE(EXCLUDED.phone, hub_customers.phone),
             external_id = COALESCE(EXCLUDED.external_id, hub_customers.external_id),
             updated_at = now()
         RETURNING *`,
        [appId, normalizeEmail(details.email), details.name ?? null, details.phone ?? null, details.externalId ?? null],
    );
    return toCustomer(row);
}

export function normalizeEmail(email: string): string {
    return email.trim().toLowerCase();
}

function toCustomer(row: CustomerRow): HubCustomer {
    return {
        id: row.id,
        appId: row.app_id,
        email: row.email,
        name: row.name,
        phone: row.phone,
        externalId: row.external_id,
        createdAt: row.created_at,
        updatedAt: row.updated_at,
    };
}
