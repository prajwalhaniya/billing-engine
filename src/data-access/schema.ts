import type { MigrationInterface, QueryRunner } from "typeorm";

export const CREATE_BILLING_TABLES_SQL = `
CREATE TABLE IF NOT EXISTS billing_orders (
    id                  uuid PRIMARY KEY,
    provider            varchar(32)  NOT NULL,
    provider_order_id   varchar      NOT NULL,
    provider_payment_id varchar,
    customer_id         varchar      NOT NULL,
    plan_id             varchar      NOT NULL,
    amount_minor        bigint       NOT NULL CONSTRAINT billing_orders_amount_minor_check CHECK (amount_minor > 0),
    currency            varchar(3)   NOT NULL,
    status              varchar(16)  NOT NULL DEFAULT 'created',
    paid_at             timestamptz,
    created_at          timestamptz  NOT NULL DEFAULT now(),
    updated_at          timestamptz  NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS billing_orders_provider_order_uq ON billing_orders (provider, provider_order_id);
CREATE INDEX IF NOT EXISTS billing_orders_customer_id_idx ON billing_orders (customer_id);

CREATE TABLE IF NOT EXISTS billing_events (
    id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    provider            varchar(32)  NOT NULL,
    provider_event_id   varchar      NOT NULL,
    provider_event_name varchar      NOT NULL,
    event_type          varchar(32)  NOT NULL,
    provider_order_id   varchar,
    provider_payment_id varchar,
    payload             jsonb        NOT NULL,
    processed_at        timestamptz,
    failure_reason      text,
    created_at          timestamptz  NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS billing_events_provider_event_uq ON billing_events (provider, provider_event_id);
CREATE INDEX IF NOT EXISTS billing_events_provider_order_id_idx ON billing_events (provider_order_id);
`.trim();

export const DROP_BILLING_TABLES_SQL = `
DROP TABLE IF EXISTS billing_events;
DROP TABLE IF EXISTS billing_orders;
`.trim();

export class CreateBillingTables1765843200000 implements MigrationInterface {
    name = "CreateBillingTables1765843200000";

    async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(CREATE_BILLING_TABLES_SQL);
    }

    async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(DROP_BILLING_TABLES_SQL);
    }
}

export const billingMigrations = [CreateBillingTables1765843200000];
