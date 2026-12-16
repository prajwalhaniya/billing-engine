import "reflect-metadata";
import {
    Check,
    Column,
    CreateDateColumn,
    Entity,
    Index,
    PrimaryColumn,
    PrimaryGeneratedColumn,
    UpdateDateColumn,
    type ValueTransformer,
} from "typeorm";
import type { BillingEventType, OrderStatus } from "../domain/types.js";

export const bigintAsNumber: ValueTransformer = {
    to: (amount: number) => amount,
    from: (storedAmount: string | null) => (storedAmount === null ? null : Number(storedAmount)),
};

@Entity("billing_orders")
@Index("billing_orders_provider_order_uq", ["provider", "providerOrderId"], { unique: true })
@Check("billing_orders_amount_minor_check", `"amount_minor" > 0`)
@Check("billing_orders_access_duration_days_check", `"access_duration_days" > 0`)
export class BillingOrder {
    @PrimaryColumn("uuid")
    id!: string;

    @Index("billing_orders_app_id_idx")
    @Column("uuid", { name: "app_id", nullable: true })
    appId!: string | null;

    @Column("varchar", { length: 32 })
    provider!: string;

    @Column("varchar", { name: "provider_order_id" })
    providerOrderId!: string;

    @Column("varchar", { name: "provider_payment_id", nullable: true })
    providerPaymentId!: string | null;

    @Index("billing_orders_customer_id_idx")
    @Column("varchar", { name: "customer_id" })
    customerId!: string;

    @Index("billing_orders_customer_email_idx")
    @Column("varchar", { name: "customer_email", nullable: true })
    customerEmail!: string | null;

    @Column("varchar", { name: "customer_name", nullable: true })
    customerName!: string | null;

    @Column("varchar", { name: "plan_id" })
    planId!: string;

    @Column("integer", { name: "access_duration_days", nullable: true })
    accessDurationDays!: number | null;

    @Column("bigint", { name: "amount_minor", transformer: bigintAsNumber })
    amountMinor!: number;

    @Column("varchar", { length: 3 })
    currency!: string;

    @Column("varchar", { length: 16, default: "created" })
    status!: OrderStatus;

    @Column("timestamptz", { name: "paid_at", nullable: true })
    paidAt!: Date | null;

    @CreateDateColumn({ type: "timestamptz", name: "created_at" })
    createdAt!: Date;

    @UpdateDateColumn({ type: "timestamptz", name: "updated_at" })
    updatedAt!: Date;
}

@Entity("billing_events")
@Index("billing_events_provider_event_uq", ["provider", "providerEventId"], { unique: true })
export class BillingEvent {
    @PrimaryGeneratedColumn("uuid")
    id!: string;

    @Column("varchar", { length: 32 })
    provider!: string;

    @Column("varchar", { name: "provider_event_id" })
    providerEventId!: string;

    @Column("varchar", { name: "provider_event_name" })
    providerEventName!: string;

    @Column("varchar", { name: "event_type", length: 32 })
    eventType!: BillingEventType;

    @Index("billing_events_provider_order_id_idx")
    @Column("varchar", { name: "provider_order_id", nullable: true })
    providerOrderId!: string | null;

    @Column("varchar", { name: "provider_payment_id", nullable: true })
    providerPaymentId!: string | null;

    @Column("jsonb")
    payload!: object;

    @Column("timestamptz", { name: "processed_at", nullable: true })
    processedAt!: Date | null;

    @Column("text", { name: "failure_reason", nullable: true })
    failureReason!: string | null;

    @CreateDateColumn({ type: "timestamptz", name: "created_at" })
    createdAt!: Date;
}

export const billingEntities = [BillingOrder, BillingEvent];
