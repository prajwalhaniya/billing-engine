import "reflect-metadata";
import { Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn } from "typeorm";

@Entity("admins")
export class AdminEntity {
    @PrimaryGeneratedColumn("uuid")
    id!: string;

    @Index("admins_username_uq", { unique: true })
    @Column("varchar", { length: 64 })
    username!: string;

    @Column("varchar", { name: "password_hash" })
    passwordHash!: string;

    @CreateDateColumn({ type: "timestamptz", name: "created_at" })
    createdAt!: Date;
}
