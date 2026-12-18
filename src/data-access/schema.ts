import type { MigrationInterface, QueryRunner } from "typeorm";

export const CREATE_BILLING_TABLES_SQL = `
CREATE TABLE IF NOT EXISTS billing_orders (
    id                  uuid PRIMARY KEY,
    provider            varchar(32)  NOT NULL,
    provider_order_id   varchar      NOT NULL,
    provider_payment_id varchar,
    subscriber_id         varchar      NOT NULL,
    plan_id             varchar      NOT NULL,
    amount_minor        bigint       NOT NULL CONSTRAINT billing_orders_amount_minor_check CHECK (amount_minor > 0),
    currency            varchar(3)   NOT NULL,
    status              varchar(16)  NOT NULL DEFAULT 'created',
    paid_at             timestamptz,
    created_at          timestamptz  NOT NULL DEFAULT now(),
    updated_at          timestamptz  NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS billing_orders_provider_order_uq ON billing_orders (provider, provider_order_id);
CREATE INDEX IF NOT EXISTS billing_orders_subscriber_id_idx ON billing_orders (subscriber_id);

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

export const ADD_SUBSCRIBER_AND_ACCESS_COLUMNS_SQL = `
ALTER TABLE billing_orders ADD COLUMN IF NOT EXISTS subscriber_email varchar;
ALTER TABLE billing_orders ADD COLUMN IF NOT EXISTS subscriber_name varchar;
ALTER TABLE billing_orders ADD COLUMN IF NOT EXISTS access_duration_days integer
    CONSTRAINT billing_orders_access_duration_days_check CHECK (access_duration_days > 0);
CREATE INDEX IF NOT EXISTS billing_orders_subscriber_email_idx ON billing_orders (subscriber_email);
`.trim();

export const ADD_ORDER_APP_ID_SQL = `
ALTER TABLE billing_orders ADD COLUMN IF NOT EXISTS app_id uuid;
CREATE INDEX IF NOT EXISTS billing_orders_app_id_idx ON billing_orders (app_id);
`.trim();

export const BILLING_TABLES_SQL = [CREATE_BILLING_TABLES_SQL, ADD_SUBSCRIBER_AND_ACCESS_COLUMNS_SQL, ADD_ORDER_APP_ID_SQL].join(
    "\n\n",
);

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

export class AddSubscriberAndAccessColumns1765929600000 implements MigrationInterface {
    name = "AddSubscriberAndAccessColumns1765929600000";

    async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(ADD_SUBSCRIBER_AND_ACCESS_COLUMNS_SQL);
    }

    async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`
DROP INDEX IF EXISTS billing_orders_subscriber_email_idx;
ALTER TABLE billing_orders DROP COLUMN IF EXISTS access_duration_days;
ALTER TABLE billing_orders DROP COLUMN IF EXISTS subscriber_name;
ALTER TABLE billing_orders DROP COLUMN IF EXISTS subscriber_email;
`);
    }
}

export class AddOrderAppId1766016000000 implements MigrationInterface {
    name = "AddOrderAppId1766016000000";

    async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(ADD_ORDER_APP_ID_SQL);
    }

    async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`
DROP INDEX IF EXISTS billing_orders_app_id_idx;
ALTER TABLE billing_orders DROP COLUMN IF EXISTS app_id;
`);
    }
}

export const billingMigrations = [
    CreateBillingTables1765843200000,
    AddSubscriberAndAccessColumns1765929600000,
    AddOrderAppId1766016000000,
];
