import jwt from "jsonwebtoken";
import type { DataSource } from "typeorm";
import { AdminEntity } from "../entities/adminEntity.js";
import { ServerError } from "../errors.js";
import { hashPassword, verifyPassword } from "./passwords.js";

const SESSION_LIFETIME = "7d";
const UNKNOWN_USER_PASSWORD_HASH = await hashPassword("timing-equalizer-for-unknown-users");

export interface AdminSession {
    adminId: string;
    username: string;
}

export interface AdminCredentials {
    username: string;
    password: string;
}

export async function isSetupRequired(dataSource: DataSource): Promise<boolean> {
    return (await dataSource.getRepository(AdminEntity).count()) === 0;
}

export async function createFirstAdmin(dataSource: DataSource, { username, password }: AdminCredentials): Promise<AdminEntity> {
    const passwordHash = await hashPassword(password);

    return await dataSource.transaction(async (transaction) => {
        await transaction.query("LOCK TABLE admins IN SHARE ROW EXCLUSIVE MODE");
        if ((await transaction.count(AdminEntity)) > 0) {
            throw new ServerError("setup_already_done", "An admin account already exists. Sign in instead.");
        }
        return await transaction.save(transaction.create(AdminEntity, { username, passwordHash }));
    });
}

export async function authenticateAdmin(dataSource: DataSource, { username, password }: AdminCredentials): Promise<AdminEntity> {
    const admin = await dataSource.getRepository(AdminEntity).findOneBy({ username });
    const isPasswordCorrect = await verifyPassword(password, admin?.passwordHash ?? UNKNOWN_USER_PASSWORD_HASH);

    if (!admin || !isPasswordCorrect) {
        throw new ServerError("invalid_credentials", "Username or password is incorrect");
    }
    return admin;
}

export function issueSessionToken(admin: AdminEntity, sessionSecret: string): string {
    return jwt.sign({ username: admin.username }, sessionSecret, { subject: admin.id, expiresIn: SESSION_LIFETIME });
}

export async function readAdminSession(
    dataSource: DataSource,
    sessionToken: string | undefined,
    sessionSecret: string,
): Promise<AdminSession | null> {
    if (!sessionToken) {
        return null;
    }

    let adminId: string | undefined;
    try {
        adminId = jwt.verify(sessionToken, sessionSecret).sub as string | undefined;
    } catch {
        return null;
    }
    if (!adminId) {
        return null;
    }

    const admin = await dataSource.getRepository(AdminEntity).findOneBy({ id: adminId });
    return admin ? { adminId: admin.id, username: admin.username } : null;
}
