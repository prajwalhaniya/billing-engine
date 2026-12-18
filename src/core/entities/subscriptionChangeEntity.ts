import "reflect-metadata";
import { Column, CreateDateColumn, Entity, Index, JoinColumn, ManyToOne, PrimaryGeneratedColumn } from "typeorm";
import { SubscriptionEntity } from "./subscriptionEntity.js";

export type SubscriptionChangeAction = "activated" | "renewed" | "granted" | "cancelled" | "refunded";

export type SubscriptionActorType = "payment" | "admin" | "app";

@Entity("subscription_changes")
export class SubscriptionChangeEntity {
    @PrimaryGeneratedColumn("uuid")
    id!: string;

    @Index("subscription_changes_subscription_id_idx")
    @Column("uuid", { name: "subscription_id" })
    subscriptionId!: string;

    @ManyToOne(() => SubscriptionEntity)
    @JoinColumn({ name: "subscription_id", foreignKeyConstraintName: "subscription_changes_subscription_id_fk" })
    subscription?: SubscriptionEntity;

    @Column("varchar", { length: 16 })
    action!: SubscriptionChangeAction;

    @Column("varchar", { length: 16 })
    actor!: SubscriptionActorType;

    @Column("varchar", { name: "actor_name", length: 64, nullable: true })
    actorName!: string | null;

    @Column("uuid", { name: "plan_id" })
    planId!: string;

    @Column("timestamptz", { name: "current_period_end" })
    currentPeriodEnd!: Date;

    @Column("uuid", { name: "order_id", nullable: true })
    orderId!: string | null;

    @Column("varchar", { length: 500, nullable: true })
    note!: string | null;

    @CreateDateColumn({ type: "timestamptz", name: "created_at" })
    createdAt!: Date;
}
