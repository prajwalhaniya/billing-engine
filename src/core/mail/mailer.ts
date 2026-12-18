import nodemailer from "nodemailer";
import type { MailConfig } from "../config.js";

export interface OutgoingEmail {
    to: string;
    subject: string;
    html: string;
}

export interface Mailer {
    send(email: OutgoingEmail): Promise<void>;
}

export function createSmtpMailer(config: MailConfig): Mailer {
    const transport = nodemailer.createTransport({
        host: config.host,
        port: config.port,
        secure: config.port === 465,
        auth: config.user ? { user: config.user, pass: config.password } : undefined,
    });

    return {
        async send({ to, subject, html }) {
            await transport.sendMail({ from: config.from, to, subject, html });
        },
    };
}
