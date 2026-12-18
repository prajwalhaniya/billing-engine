import "reflect-metadata";
import { Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn } from "typeorm";

@Entity("jobs")
export class JobEntity {
    @PrimaryGeneratedColumn("uuid")
    id!: string;

    @Column("varchar", { length: 64 })
    type!: string;

    @Column("jsonb")
    payload!: object;

    @Index("jobs_run_at_idx")
    @Column("timestamptz", { name: "run_at", default: () => "now()" })
    runAt!: Date;

    @Column("timestamptz", { name: "locked_until", nullable: true })
    lockedUntil!: Date | null;

    @Column("integer", { default: 0 })
    attempts!: number;

    @Column("text", { name: "last_error", nullable: true })
    lastError!: string | null;

    @Column("timestamptz", { name: "completed_at", nullable: true })
    completedAt!: Date | null;

    @Column("timestamptz", { name: "failed_at", nullable: true })
    failedAt!: Date | null;

    @CreateDateColumn({ type: "timestamptz", name: "created_at" })
    createdAt!: Date;
}
