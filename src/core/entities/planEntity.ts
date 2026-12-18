import "reflect-metadata";
import { Check, Column, CreateDateColumn, Entity, Index, JoinColumn, ManyToOne, PrimaryGeneratedColumn, UpdateDateColumn } from "typeorm";
import { bigintAsNumber } from "../../data-access/entities/columnTransformers.js";
import type { BillingInterval } from "../subscriptions/billingPeriods.js";
import { AppEntity } from "./appEntity.js";

@Entity("plans")
@Check("plans_amount_minor_check", `"amount_minor" > 0`)
export class PlanEntity {
    @PrimaryGeneratedColumn("uuid")
    id!: string;

    @Index("plans_app_id_idx")
    @Column("uuid", { name: "app_id" })
    appId!: string;

    @ManyToOne(() => AppEntity)
    @JoinColumn({ name: "app_id", foreignKeyConstraintName: "plans_app_id_fk" })
    app?: AppEntity;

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
