import "reflect-metadata";
import { Column, CreateDateColumn, Entity, Index, JoinColumn, ManyToOne, PrimaryGeneratedColumn, UpdateDateColumn } from "typeorm";
import { AppEntity } from "./appEntity.js";

@Entity("subscribers")
@Index("subscribers_app_email_uq", ["appId", "email"], { unique: true })
@Index("subscribers_app_external_id_uq", ["appId", "externalId"], { unique: true })
@Index("subscribers_app_created_idx", ["appId", "createdAt", "id"])
export class SubscriberEntity {
    @PrimaryGeneratedColumn("uuid")
    id!: string;

    @Column("uuid", { name: "app_id" })
    appId!: string;

    @ManyToOne(() => AppEntity)
    @JoinColumn({ name: "app_id", foreignKeyConstraintName: "subscribers_app_id_fk" })
    app?: AppEntity;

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
