import type { MigrationInterface, QueryRunner } from "typeorm";

export const CREATE_CORE_TABLES_SQL = `
CREATE TABLE IF NOT EXISTS admins (
    id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    username        varchar(64)  NOT NULL,
    password_hash   varchar      NOT NULL,
    created_at      timestamptz  NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS admins_username_uq ON admins (username);

CREATE TABLE IF NOT EXISTS apps (
    id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    name            varchar(100) NOT NULL,
    domain          varchar      NOT NULL,
    callback_url      varchar,
    webhook_secret    varchar      NOT NULL,
    pricing_headline  varchar(120),
    pricing_subtitle  varchar(300),
    archived_at       timestamptz,
    created_at      timestamptz  NOT NULL DEFAULT now(),
    updated_at      timestamptz  NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS plans (
    id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    app_id            uuid         NOT NULL CONSTRAINT plans_app_id_fk REFERENCES apps (id),
    name              varchar(100) NOT NULL,
    amount_minor      bigint       NOT NULL CONSTRAINT plans_amount_minor_check CHECK (amount_minor > 0),
    currency          varchar(3)   NOT NULL,
    billing_interval  varchar(16)  NOT NULL,
    is_active         boolean      NOT NULL DEFAULT true,
    features          jsonb        NOT NULL DEFAULT '[]',
    archived_at       timestamptz,
    created_at        timestamptz  NOT NULL DEFAULT now(),
    updated_at        timestamptz  NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS plans_app_id_idx ON plans (app_id);

CREATE TABLE IF NOT EXISTS api_keys (
    id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    app_id        uuid         NOT NULL CONSTRAINT api_keys_app_id_fk REFERENCES apps (id),
    key_id        varchar(32)  NOT NULL,
    secret_hash   varchar(64)  NOT NULL,
    last_used_at  timestamptz,
    revoked_at    timestamptz,
    created_at    timestamptz  NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS api_keys_app_id_idx ON api_keys (app_id);
CREATE UNIQUE INDEX IF NOT EXISTS api_keys_key_id_uq ON api_keys (key_id);

CREATE TABLE IF NOT EXISTS subscribers (
    id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    app_id       uuid         NOT NULL CONSTRAINT subscribers_app_id_fk REFERENCES apps (id),
    email        varchar      NOT NULL,
    name         varchar,
    phone        varchar,
    external_id  varchar,
    created_at   timestamptz  NOT NULL DEFAULT now(),
    updated_at   timestamptz  NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS subscribers_app_email_uq ON subscribers (app_id, email);
CREATE UNIQUE INDEX IF NOT EXISTS subscribers_app_external_id_uq ON subscribers (app_id, external_id);
CREATE INDEX IF NOT EXISTS subscribers_app_created_idx ON subscribers (app_id, created_at, id);

CREATE TABLE IF NOT EXISTS subscriptions (
    id                    uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    app_id                uuid         NOT NULL CONSTRAINT subscriptions_app_id_fk REFERENCES apps (id),
    subscriber_id         uuid         NOT NULL CONSTRAINT subscriptions_subscriber_id_fk REFERENCES subscribers (id),
    plan_id               uuid         NOT NULL CONSTRAINT subscriptions_plan_id_fk REFERENCES plans (id),
    status                varchar(16)  NOT NULL,
    current_period_start  timestamptz  NOT NULL,
    current_period_end    timestamptz  NOT NULL,
    last_order_id         uuid,
    source                varchar(16)  NOT NULL DEFAULT 'payment',
    cancelled_at          timestamptz,
    created_at            timestamptz  NOT NULL DEFAULT now(),
    updated_at            timestamptz  NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS subscriptions_app_id_idx ON subscriptions (app_id);
CREATE UNIQUE INDEX IF NOT EXISTS subscriptions_subscriber_id_uq ON subscriptions (subscriber_id);

CREATE TABLE IF NOT EXISTS subscription_changes (
    id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    subscription_id     uuid         NOT NULL CONSTRAINT subscription_changes_subscription_id_fk REFERENCES subscriptions (id),
    action              varchar(16)  NOT NULL,
    actor               varchar(16)  NOT NULL,
    actor_name          varchar(64),
    plan_id             uuid         NOT NULL,
    current_period_end  timestamptz  NOT NULL,
    order_id            uuid,
    note                varchar(500),
    created_at          timestamptz  NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS subscription_changes_subscription_id_idx ON subscription_changes (subscription_id);

CREATE TABLE IF NOT EXISTS invoice_settings (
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

CREATE TABLE IF NOT EXISTS jobs (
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
CREATE INDEX IF NOT EXISTS jobs_run_at_idx ON jobs (run_at);
`.trim();

export const DROP_CORE_TABLES_SQL = `
DROP TABLE IF EXISTS jobs;
DROP TABLE IF EXISTS invoice_settings;
DROP TABLE IF EXISTS subscription_changes;
DROP TABLE IF EXISTS subscriptions;
DROP TABLE IF EXISTS subscribers;
DROP TABLE IF EXISTS api_keys;
DROP TABLE IF EXISTS plans;
DROP TABLE IF EXISTS apps;
DROP TABLE IF EXISTS admins;
`.trim();

export class CreateCoreTables1766102400000 implements MigrationInterface {
    name = "CreateCoreTables1766102400000";

    async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(CREATE_CORE_TABLES_SQL);
    }

    async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(DROP_CORE_TABLES_SQL);
    }
}
