import type { MigrationInterface, QueryRunner } from "typeorm";

export const CREATE_HUB_TABLES_SQL = `
CREATE TABLE IF NOT EXISTS hub_admins (
    id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    username        varchar(64)  NOT NULL,
    password_hash   varchar      NOT NULL,
    created_at      timestamptz  NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS hub_admins_username_uq ON hub_admins (username);

CREATE TABLE IF NOT EXISTS hub_apps (
    id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    name            varchar(100) NOT NULL,
    domain          varchar      NOT NULL,
    callback_url    varchar,
    webhook_secret  varchar      NOT NULL,
    archived_at     timestamptz,
    created_at      timestamptz  NOT NULL DEFAULT now(),
    updated_at      timestamptz  NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS hub_plans (
    id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    app_id            uuid         NOT NULL CONSTRAINT hub_plans_app_id_fk REFERENCES hub_apps (id),
    name              varchar(100) NOT NULL,
    amount_minor      bigint       NOT NULL CONSTRAINT hub_plans_amount_minor_check CHECK (amount_minor > 0),
    currency          varchar(3)   NOT NULL,
    billing_interval  varchar(16)  NOT NULL,
    is_active         boolean      NOT NULL DEFAULT true,
    archived_at       timestamptz,
    created_at        timestamptz  NOT NULL DEFAULT now(),
    updated_at        timestamptz  NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS hub_plans_app_id_idx ON hub_plans (app_id);

CREATE TABLE IF NOT EXISTS hub_api_keys (
    id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    app_id        uuid         NOT NULL CONSTRAINT hub_api_keys_app_id_fk REFERENCES hub_apps (id),
    key_id        varchar(32)  NOT NULL,
    secret_hash   varchar(64)  NOT NULL,
    last_used_at  timestamptz,
    revoked_at    timestamptz,
    created_at    timestamptz  NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS hub_api_keys_app_id_idx ON hub_api_keys (app_id);
CREATE UNIQUE INDEX IF NOT EXISTS hub_api_keys_key_id_uq ON hub_api_keys (key_id);

CREATE TABLE IF NOT EXISTS hub_customers (
    id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    app_id       uuid         NOT NULL CONSTRAINT hub_customers_app_id_fk REFERENCES hub_apps (id),
    email        varchar      NOT NULL,
    name         varchar,
    phone        varchar,
    external_id  varchar,
    created_at   timestamptz  NOT NULL DEFAULT now(),
    updated_at   timestamptz  NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS hub_customers_app_email_uq ON hub_customers (app_id, email);
CREATE INDEX IF NOT EXISTS hub_customers_app_external_id_idx ON hub_customers (app_id, external_id);

CREATE TABLE IF NOT EXISTS hub_subscriptions (
    id                    uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    app_id                uuid         NOT NULL CONSTRAINT hub_subscriptions_app_id_fk REFERENCES hub_apps (id),
    customer_id           uuid         NOT NULL CONSTRAINT hub_subscriptions_customer_id_fk REFERENCES hub_customers (id),
    plan_id               uuid         NOT NULL CONSTRAINT hub_subscriptions_plan_id_fk REFERENCES hub_plans (id),
    status                varchar(16)  NOT NULL,
    current_period_start  timestamptz  NOT NULL,
    current_period_end    timestamptz  NOT NULL,
    last_order_id         uuid         NOT NULL,
    created_at            timestamptz  NOT NULL DEFAULT now(),
    updated_at            timestamptz  NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS hub_subscriptions_app_id_idx ON hub_subscriptions (app_id);
CREATE UNIQUE INDEX IF NOT EXISTS hub_subscriptions_customer_id_uq ON hub_subscriptions (customer_id);

CREATE TABLE IF NOT EXISTS hub_invoice_settings (
    id                smallint PRIMARY KEY,
    business_name     text,
    business_email    text,
    business_phone    text,
    business_website  text,
    address_line1     text,
    address_line2     text,
    city              text,
    state             text,
    country           text,
    postal_code       text,
    tax_name          text,
    tax_number        text,
    footer_note       text,
    updated_at        timestamptz  NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS hub_jobs (
    id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    type          varchar(64)  NOT NULL,
    payload       jsonb        NOT NULL,
    run_at        timestamptz  NOT NULL DEFAULT now(),
    locked_until  timestamptz,
    attempts      integer      NOT NULL DEFAULT 0,
    last_error    text,
    completed_at  timestamptz,
    failed_at     timestamptz,
    created_at    timestamptz  NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS hub_jobs_run_at_idx ON hub_jobs (run_at);
`.trim();

export const ADD_PRICING_CONTENT_SQL = `
ALTER TABLE hub_plans ADD COLUMN IF NOT EXISTS features jsonb NOT NULL DEFAULT '[]';
ALTER TABLE hub_apps ADD COLUMN IF NOT EXISTS pricing_headline varchar(120);
ALTER TABLE hub_apps ADD COLUMN IF NOT EXISTS pricing_subtitle varchar(300);
`.trim();

export const DROP_HUB_TABLES_SQL = `
DROP TABLE IF EXISTS hub_jobs;
DROP TABLE IF EXISTS hub_invoice_settings;
DROP TABLE IF EXISTS hub_subscriptions;
DROP TABLE IF EXISTS hub_customers;
DROP TABLE IF EXISTS hub_api_keys;
DROP TABLE IF EXISTS hub_plans;
DROP TABLE IF EXISTS hub_apps;
DROP TABLE IF EXISTS hub_admins;
`.trim();

export class CreateHubTables1766102400000 implements MigrationInterface {
    name = "CreateHubTables1766102400000";

    async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(CREATE_HUB_TABLES_SQL);
    }

    async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(DROP_HUB_TABLES_SQL);
    }
}

export class AddPricingContent1766188800000 implements MigrationInterface {
    name = "AddPricingContent1766188800000";

    async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(ADD_PRICING_CONTENT_SQL);
    }

    async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`
ALTER TABLE hub_apps DROP COLUMN IF EXISTS pricing_subtitle;
ALTER TABLE hub_apps DROP COLUMN IF EXISTS pricing_headline;
ALTER TABLE hub_plans DROP COLUMN IF EXISTS features;
`);
    }
}
