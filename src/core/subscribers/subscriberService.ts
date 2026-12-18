import { QueryFailedError, type DataSource, type EntityManager } from "typeorm";
import { buildCursorPage, type CursorPage, type CursorPageRequest } from "../../domain/pagination.js";
import { SubscriberEntity } from "../entities/subscriberEntity.js";
import { ServerError, notFound } from "../errors.js";

export interface SubscriberDetails {
    email: string;
    name?: string;
    phone?: string;
}

export interface CheckoutSubscriberDetails extends SubscriberDetails {
    externalId?: string;
}

export interface SubscriberChanges {
    email?: string;
    name?: string | null;
    phone?: string | null;
    externalId?: string | null;
}

export interface SavedSubscriber {
    subscriber: SubscriberEntity;
    created: boolean;
}

interface SubscriberRow {
    id: string;
    app_id: string;
    email: string;
    name: string | null;
    phone: string | null;
    external_id: string | null;
    created_at: Date;
    updated_at: Date;
}

const UNIQUE_VIOLATION = "23505";

export function normalizeEmail(email: string): string {
    return email.trim().toLowerCase();
}

export async function resolveCheckoutSubscriber(
    dataSource: DataSource,
    appId: string,
    { externalId, ...details }: CheckoutSubscriberDetails,
): Promise<SubscriberEntity> {
    if (externalId) {
        const { subscriber } = await saveSubscriberByExternalId(dataSource, appId, externalId, details);
        return subscriber;
    }
    return await upsertSubscriberByEmail(dataSource, appId, details);
}

export async function saveSubscriberByExternalId(
    dataSource: DataSource,
    appId: string,
    externalId: string,
    details: SubscriberDetails,
): Promise<SavedSubscriber> {
    const email = normalizeEmail(details.email);

    return await translateUniqueViolation(() =>
        dataSource.transaction(async (transaction) => {
            const subscribers = transaction.getRepository(SubscriberEntity);
            const linkedSubscriber = await subscribers.findOne({ where: { appId, externalId }, lock: { mode: "pessimistic_write" } });
            if (linkedSubscriber) {
                await assertEmailIsFree(transaction, appId, email, linkedSubscriber.id);
                applyDetails(linkedSubscriber, email, details);
                return { subscriber: await subscribers.save(linkedSubscriber), created: false };
            }

            const subscriberWithEmail = await subscribers.findOne({ where: { appId, email }, lock: { mode: "pessimistic_write" } });
            if (subscriberWithEmail?.externalId) {
                throw new ServerError("conflict", `Email ${email} already belongs to subscriber ${subscriberWithEmail.externalId}`);
            }
            if (subscriberWithEmail) {
                subscriberWithEmail.externalId = externalId;
                applyDetails(subscriberWithEmail, email, details);
                return { subscriber: await subscribers.save(subscriberWithEmail), created: false };
            }

            const newSubscriber = subscribers.create({ appId, externalId, email, name: details.name ?? null, phone: details.phone ?? null });
            return { subscriber: await subscribers.save(newSubscriber), created: true };
        }),
    );
}

export async function updateSubscriber(dataSource: DataSource, subscriberId: string, changes: SubscriberChanges): Promise<SubscriberEntity> {
    const subscribers = dataSource.getRepository(SubscriberEntity);
    const subscriber = await findSubscriber(dataSource, subscriberId);
    const email = changes.email === undefined ? subscriber.email : normalizeEmail(changes.email);

    Object.assign(subscriber, {
        email,
        ...(changes.name !== undefined && { name: changes.name }),
        ...(changes.phone !== undefined && { phone: changes.phone }),
        ...(changes.externalId !== undefined && { externalId: changes.externalId }),
    });
    return await translateUniqueViolation(() => subscribers.save(subscriber));
}

export async function findSubscriber(dataSource: DataSource, subscriberId: string): Promise<SubscriberEntity> {
    const subscriber = await dataSource.getRepository(SubscriberEntity).findOneBy({ id: subscriberId });
    if (!subscriber) {
        throw notFound(`Subscriber ${subscriberId}`);
    }
    return subscriber;
}

export async function findSubscriberByExternalId(dataSource: DataSource, appId: string, externalId: string): Promise<SubscriberEntity | null> {
    return await dataSource.getRepository(SubscriberEntity).findOneBy({ appId, externalId });
}

export async function requireSubscriberByExternalId(dataSource: DataSource, appId: string, externalId: string): Promise<SubscriberEntity> {
    const subscriber = await findSubscriberByExternalId(dataSource, appId, externalId);
    if (!subscriber) {
        throw notFound(`Subscriber ${externalId}`);
    }
    return subscriber;
}

const MIN_PHONE_DIGITS = 7;

export type SubscriberFilter = { email: string } | { phone: string } | null;

interface SubscriberRowWithPosition extends SubscriberRow {
    position_created_at: string;
}

export async function listAppSubscribers(
    dataSource: DataSource,
    appId: string,
    filter: SubscriberFilter,
    { limit, after }: CursorPageRequest,
): Promise<CursorPage<SubscriberEntity>> {
    const parameters: unknown[] = [appId];
    const addParameter = (value: unknown) => {
        parameters.push(value);
        return `$${parameters.length}`;
    };

    const conditions = ["app_id = $1"];
    if (filter && "email" in filter) {
        conditions.push(`email = ${addParameter(normalizeEmail(filter.email))}`);
    }
    if (filter && "phone" in filter) {
        const digits = addParameter(toPhoneDigits(filter.phone));
        conditions.push(
            `length(regexp_replace(coalesce(phone, ''), '\\D', '', 'g')) >= ${MIN_PHONE_DIGITS}`,
            `(regexp_replace(phone, '\\D', '', 'g') LIKE '%' || ${digits} OR ${digits} LIKE '%' || regexp_replace(phone, '\\D', '', 'g'))`,
        );
    }
    if (after) {
        conditions.push(`(created_at, id) > (${addParameter(after.createdAt)}::timestamptz, ${addParameter(after.id)}::uuid)`);
    }

    const rows: SubscriberRowWithPosition[] = await dataSource.query(
        `SELECT *, created_at::text AS position_created_at
         FROM subscribers
         WHERE ${conditions.join(" AND ")}
         ORDER BY created_at, id
         LIMIT ${limit + 1}`,
        parameters,
    );
    const page = buildCursorPage(rows, limit, (row) => ({ createdAt: row.position_created_at, id: row.id }));
    return { items: page.items.map(toSubscriber), nextCursor: page.nextCursor };
}

export async function findSubscriberByEmail(dataSource: DataSource, appId: string, email: string): Promise<SubscriberEntity | null> {
    return await dataSource.getRepository(SubscriberEntity).findOneBy({ appId, email: normalizeEmail(email) });
}

export function describeSubscriber(subscriber: SubscriberEntity) {
    return { id: subscriber.id, email: subscriber.email, name: subscriber.name, externalId: subscriber.externalId };
}

async function upsertSubscriberByEmail(dataSource: DataSource, appId: string, details: SubscriberDetails): Promise<SubscriberEntity> {
    const [row]: SubscriberRow[] = await dataSource.query(
        `INSERT INTO subscribers (app_id, email, name, phone)
         VALUES ($1, $2, $3, $4)
         ON CONFLICT (app_id, email) DO UPDATE SET
             name = COALESCE(EXCLUDED.name, subscribers.name),
             phone = COALESCE(EXCLUDED.phone, subscribers.phone),
             updated_at = now()
         RETURNING *`,
        [appId, normalizeEmail(details.email), details.name ?? null, details.phone ?? null],
    );
    return toSubscriber(row);
}

async function assertEmailIsFree(transaction: EntityManager, appId: string, email: string, ownerId: string): Promise<void> {
    const subscriberWithEmail = await transaction.findOneBy(SubscriberEntity, { appId, email });
    if (subscriberWithEmail && subscriberWithEmail.id !== ownerId) {
        throw new ServerError("conflict", `Email ${email} already belongs to another subscriber of this app`);
    }
}

function toPhoneDigits(phone: string): string {
    return phone.replace(/\D/g, "");
}

function applyDetails(subscriber: SubscriberEntity, email: string, details: SubscriberDetails): void {
    subscriber.email = email;
    subscriber.name = details.name ?? subscriber.name;
    subscriber.phone = details.phone ?? subscriber.phone;
}

async function translateUniqueViolation<T>(save: () => Promise<T>): Promise<T> {
    try {
        return await save();
    } catch (error) {
        const isUniqueViolation = error instanceof QueryFailedError && (error.driverError as { code?: string }).code === UNIQUE_VIOLATION;
        if (isUniqueViolation) {
            throw new ServerError("conflict", "Another subscriber of this app already has this email or external ID");
        }
        throw error;
    }
}

function toSubscriber(row: SubscriberRow): SubscriberEntity {
    return {
        id: row.id,
        appId: row.app_id,
        email: row.email,
        name: row.name,
        phone: row.phone,
        externalId: row.external_id,
        createdAt: row.created_at,
        updatedAt: row.updated_at,
    };
}
