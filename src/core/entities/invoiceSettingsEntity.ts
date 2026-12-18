import "reflect-metadata";
import { Column, Entity, PrimaryColumn, UpdateDateColumn } from "typeorm";

@Entity("invoice_settings")
export class InvoiceSettingsEntity {
    @PrimaryColumn("smallint")
    id!: number;

    @Column("text", { name: "business_name", nullable: true })
    businessName!: string | null;

    @Column("text", { name: "business_email", nullable: true })
    businessEmail!: string | null;

    @Column("text", { name: "business_phone", nullable: true })
    businessPhone!: string | null;

    @Column("text", { name: "business_website", nullable: true })
    businessWebsite!: string | null;

    @Column("text", { name: "address_line1", nullable: true })
    addressLine1!: string | null;

    @Column("text", { name: "address_line2", nullable: true })
    addressLine2!: string | null;

    @Column("text", { nullable: true })
    city!: string | null;

    @Column("text", { nullable: true })
    state!: string | null;

    @Column("text", { nullable: true })
    country!: string | null;

    @Column("text", { name: "postal_code", nullable: true })
    postalCode!: string | null;

    @Column("text", { name: "tax_name", nullable: true })
    taxName!: string | null;

    @Column("text", { name: "tax_number", nullable: true })
    taxNumber!: string | null;

    @Column("text", { name: "footer_note", nullable: true })
    footerNote!: string | null;

    @UpdateDateColumn({ type: "timestamptz", name: "updated_at" })
    updatedAt!: Date;
}
