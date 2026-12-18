import "reflect-metadata";
import { Column, CreateDateColumn, Entity, Index, JoinColumn, ManyToOne, PrimaryGeneratedColumn } from "typeorm";
import { AppEntity } from "./appEntity.js";

@Entity("api_keys")
export class ApiKeyEntity {
    @PrimaryGeneratedColumn("uuid")
    id!: string;

    @Index("api_keys_app_id_idx")
    @Column("uuid", { name: "app_id" })
    appId!: string;

    @ManyToOne(() => AppEntity)
    @JoinColumn({ name: "app_id", foreignKeyConstraintName: "api_keys_app_id_fk" })
    app?: AppEntity;

    @Index("api_keys_key_id_uq", { unique: true })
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
