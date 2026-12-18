import "reflect-metadata";
import { Column, CreateDateColumn, Entity, Index, JoinColumn, ManyToOne, PrimaryGeneratedColumn, UpdateDateColumn } from "typeorm";
import { AppEntity } from "./appEntity.js";
import { PlanEntity } from "./planEntity.js";
import { SubscriberEntity } from "./subscriberEntity.js";

export type SubscriptionStatus = "active" | "cancelled";

export type SubscriptionSource = "payment" | "manual";

@Entity("subscriptions")
export class SubscriptionEntity {
    @PrimaryGeneratedColumn("uuid")
    id!: string;

    @Index("subscriptions_app_id_idx")
    @Column("uuid", { name: "app_id" })
    appId!: string;

    @ManyToOne(() => AppEntity)
    @JoinColumn({ name: "app_id", foreignKeyConstraintName: "subscriptions_app_id_fk" })
    app?: AppEntity;

    @Index("subscriptions_subscriber_id_uq", { unique: true })
    @Column("uuid", { name: "subscriber_id" })
    subscriberId!: string;

    @ManyToOne(() => SubscriberEntity)
    @JoinColumn({ name: "subscriber_id", foreignKeyConstraintName: "subscriptions_subscriber_id_fk" })
    subscriber?: SubscriberEntity;

    @Column("uuid", { name: "plan_id" })
    planId!: string;

    @ManyToOne(() => PlanEntity)
    @JoinColumn({ name: "plan_id", foreignKeyConstraintName: "subscriptions_plan_id_fk" })
    plan?: PlanEntity;

    @Column("varchar", { length: 16 })
    status!: SubscriptionStatus;

    @Column("timestamptz", { name: "current_period_start" })
    currentPeriodStart!: Date;

    @Column("timestamptz", { name: "current_period_end" })
    currentPeriodEnd!: Date;

    @Column("uuid", { name: "last_order_id", nullable: true })
    lastOrderId!: string | null;

    @Column("varchar", { length: 16, default: "payment" })
    source!: SubscriptionSource;

    @Column("timestamptz", { name: "cancelled_at", nullable: true })
    cancelledAt!: Date | null;

    @CreateDateColumn({ type: "timestamptz", name: "created_at" })
    createdAt!: Date;

    @UpdateDateColumn({ type: "timestamptz", name: "updated_at" })
    updatedAt!: Date;
}
