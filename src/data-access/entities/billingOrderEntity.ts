import "reflect-metadata";
import { Check, Column, CreateDateColumn, Entity, Index, PrimaryColumn, UpdateDateColumn } from "typeorm";
import type { OrderStatus } from "../../domain/types.js";
import { bigintAsNumber } from "./columnTransformers.js";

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

    @Index("billing_orders_subscriber_id_idx")
    @Column("varchar", { name: "subscriber_id" })
    subscriberId!: string;

    @Index("billing_orders_subscriber_email_idx")
    @Column("varchar", { name: "subscriber_email", nullable: true })
    subscriberEmail!: string | null;

    @Column("varchar", { name: "subscriber_name", nullable: true })
    subscriberName!: string | null;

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
