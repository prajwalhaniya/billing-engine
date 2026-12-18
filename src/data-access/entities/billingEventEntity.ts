import "reflect-metadata";
import { Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn } from "typeorm";
import type { BillingEventType } from "../../domain/types.js";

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
