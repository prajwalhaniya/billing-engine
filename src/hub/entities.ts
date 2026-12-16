import "reflect-metadata";
import {
    Check,
    Column,
    CreateDateColumn,
    Entity,
    Index,
    JoinColumn,
    ManyToOne,
    PrimaryColumn,
    PrimaryGeneratedColumn,
    UpdateDateColumn,
} from "typeorm";
import { bigintAsNumber } from "../data-access/entities.js";
import type { BillingInterval } from "./subscriptions/billingPeriods.js";

export type SubscriptionStatus = "active" | "cancelled";

@Entity("hub_admins")
export class HubAdmin {
    @PrimaryGeneratedColumn("uuid")
    id!: string;

    @Index("hub_admins_username_uq", { unique: true })
    @Column("varchar", { length: 64 })
    username!: string;

    @Column("varchar", { name: "password_hash" })
    passwordHash!: string;

    @CreateDateColumn({ type: "timestamptz", name: "created_at" })
    createdAt!: Date;
}

@Entity("hub_apps")
export class HubApp {
    @PrimaryGeneratedColumn("uuid")
    id!: string;

    @Column("varchar", { length: 100 })
    name!: string;

    @Column("varchar")
    domain!: string;

    @Column("varchar", { name: "callback_url", nullable: true })
    callbackUrl!: string | null;

    @Column("varchar", { name: "webhook_secret" })
    webhookSecret!: string;

    @Column("varchar", { name: "pricing_headline", length: 120, nullable: true })
    pricingHeadline!: string | null;

    @Column("varchar", { name: "pricing_subtitle", length: 300, nullable: true })
    pricingSubtitle!: string | null;

    @Column("timestamptz", { name: "archived_at", nullable: true })
    archivedAt!: Date | null;

    @CreateDateColumn({ type: "timestamptz", name: "created_at" })
    createdAt!: Date;

    @UpdateDateColumn({ type: "timestamptz", name: "updated_at" })
    updatedAt!: Date;
}

@Entity("hub_plans")
@Check("hub_plans_amount_minor_check", `"amount_minor" > 0`)
export class HubPlan {
    @PrimaryGeneratedColumn("uuid")
    id!: string;

    @Index("hub_plans_app_id_idx")
    @Column("uuid", { name: "app_id" })
    appId!: string;

    @ManyToOne(() => HubApp)
    @JoinColumn({ name: "app_id", foreignKeyConstraintName: "hub_plans_app_id_fk" })
    app?: HubApp;

    @Column("varchar", { length: 100 })
    name!: string;

    @Column("bigint", { name: "amount_minor", transformer: bigintAsNumber })
    amountMinor!: number;

    @Column("varchar", { length: 3 })
    currency!: string;

    @Column("varchar", { name: "billing_interval", length: 16 })
    billingInterval!: BillingInterval;

    @Column("boolean", { name: "is_active", default: true })
    isActive!: boolean;

    @Column("jsonb", { default: () => "'[]'" })
    features!: string[];

    @Column("timestamptz", { name: "archived_at", nullable: true })
    archivedAt!: Date | null;

    @CreateDateColumn({ type: "timestamptz", name: "created_at" })
    createdAt!: Date;

    @UpdateDateColumn({ type: "timestamptz", name: "updated_at" })
    updatedAt!: Date;
}

@Entity("hub_api_keys")
export class HubApiKey {
    @PrimaryGeneratedColumn("uuid")
    id!: string;

    @Index("hub_api_keys_app_id_idx")
    @Column("uuid", { name: "app_id" })
    appId!: string;

    @ManyToOne(() => HubApp)
    @JoinColumn({ name: "app_id", foreignKeyConstraintName: "hub_api_keys_app_id_fk" })
    app?: HubApp;

    @Index("hub_api_keys_key_id_uq", { unique: true })
    @Column("varchar", { name: "key_id", length: 32 })
    keyId!: string;

    @Column("varchar", { name: "secret_hash", length: 64 })
    secretHash!: string;

    @Column("timestamptz", { name: "last_used_at", nullable: true })
    lastUsedAt!: Date | null;

    @Column("timestamptz", { name: "revoked_at", nullable: true })
    revokedAt!: Date | null;

    @CreateDateColumn({ type: "timestamptz", name: "created_at" })
    createdAt!: Date;
}

@Entity("hub_customers")
@Index("hub_customers_app_email_uq", ["appId", "email"], { unique: true })
@Index("hub_customers_app_external_id_idx", ["appId", "externalId"])
export class HubCustomer {
    @PrimaryGeneratedColumn("uuid")
    id!: string;

    @Column("uuid", { name: "app_id" })
    appId!: string;

    @ManyToOne(() => HubApp)
    @JoinColumn({ name: "app_id", foreignKeyConstraintName: "hub_customers_app_id_fk" })
    app?: HubApp;

    @Column("varchar")
    email!: string;

    @Column("varchar", { nullable: true })
    name!: string | null;

    @Column("varchar", { nullable: true })
    phone!: string | null;

    @Column("varchar", { name: "external_id", nullable: true })
    externalId!: string | null;

    @CreateDateColumn({ type: "timestamptz", name: "created_at" })
    createdAt!: Date;

    @UpdateDateColumn({ type: "timestamptz", name: "updated_at" })
    updatedAt!: Date;
}

@Entity("hub_subscriptions")
export class HubSubscription {
    @PrimaryGeneratedColumn("uuid")
    id!: string;

    @Index("hub_subscriptions_app_id_idx")
    @Column("uuid", { name: "app_id" })
    appId!: string;

    @ManyToOne(() => HubApp)
    @JoinColumn({ name: "app_id", foreignKeyConstraintName: "hub_subscriptions_app_id_fk" })
    app?: HubApp;

    @Index("hub_subscriptions_customer_id_uq", { unique: true })
    @Column("uuid", { name: "customer_id" })
    customerId!: string;

    @ManyToOne(() => HubCustomer)
    @JoinColumn({ name: "customer_id", foreignKeyConstraintName: "hub_subscriptions_customer_id_fk" })
    customer?: HubCustomer;

    @Column("uuid", { name: "plan_id" })
    planId!: string;

    @ManyToOne(() => HubPlan)
    @JoinColumn({ name: "plan_id", foreignKeyConstraintName: "hub_subscriptions_plan_id_fk" })
    plan?: HubPlan;

    @Column("varchar", { length: 16 })
    status!: SubscriptionStatus;

    @Column("timestamptz", { name: "current_period_start" })
    currentPeriodStart!: Date;

    @Column("timestamptz", { name: "current_period_end" })
    currentPeriodEnd!: Date;

    @Column("uuid", { name: "last_order_id" })
    lastOrderId!: string;

    @CreateDateColumn({ type: "timestamptz", name: "created_at" })
    createdAt!: Date;

    @UpdateDateColumn({ type: "timestamptz", name: "updated_at" })
    updatedAt!: Date;
}

@Entity("hub_invoice_settings")
export class HubInvoiceSettings {
    @PrimaryColumn("smallint")
    id!: number;

    @Column("text", { name: "business_name", nullable: true })
    businessName!: string | null;

    @Column("text", { name: "business_email", nullable: true })
    businessEmail!: string | null;

    @Column("text", { name: "business_phone", nullable: true })
    businessPhone!: string | null;

    @Column("text", { name: "business_website", nullable: true })
    businessWebsite!: string | null;

    @Column("text", { name: "address_line1", nullable: true })
    addressLine1!: string | null;

    @Column("text", { name: "address_line2", nullable: true })
    addressLine2!: string | null;

    @Column("text", { nullable: true })
    city!: string | null;

    @Column("text", { nullable: true })
    state!: string | null;

    @Column("text", { nullable: true })
    country!: string | null;

    @Column("text", { name: "postal_code", nullable: true })
    postalCode!: string | null;

    @Column("text", { name: "tax_name", nullable: true })
    taxName!: string | null;

    @Column("text", { name: "tax_number", nullable: true })
    taxNumber!: string | null;

    @Column("text", { name: "footer_note", nullable: true })
    footerNote!: string | null;

    @UpdateDateColumn({ type: "timestamptz", name: "updated_at" })
    updatedAt!: Date;
}

@Entity("hub_jobs")
export class HubJob {
    @PrimaryGeneratedColumn("uuid")
    id!: string;

    @Column("varchar", { length: 64 })
    type!: string;

    @Column("jsonb")
    payload!: object;

    @Index("hub_jobs_run_at_idx")
    @Column("timestamptz", { name: "run_at", default: () => "now()" })
    runAt!: Date;

    @Column("timestamptz", { name: "locked_until", nullable: true })
    lockedUntil!: Date | null;

    @Column("integer", { default: 0 })
    attempts!: number;

    @Column("text", { name: "last_error", nullable: true })
    lastError!: string | null;

    @Column("timestamptz", { name: "completed_at", nullable: true })
    completedAt!: Date | null;

    @Column("timestamptz", { name: "failed_at", nullable: true })
    failedAt!: Date | null;

    @CreateDateColumn({ type: "timestamptz", name: "created_at" })
    createdAt!: Date;
}

export const hubEntities = [HubAdmin, HubApp, HubPlan, HubApiKey, HubCustomer, HubSubscription, HubInvoiceSettings, HubJob];
