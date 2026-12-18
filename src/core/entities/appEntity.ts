import "reflect-metadata";
import { Column, CreateDateColumn, Entity, PrimaryGeneratedColumn, UpdateDateColumn } from "typeorm";

@Entity("apps")
export class AppEntity {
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
