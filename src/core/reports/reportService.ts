import type { DataSource } from "typeorm";
import { offsetOf, toNumberedPage, type NumberedPage, type NumberedPageRequest } from "../../domain/pagination.js";
import type { OrderStatus } from "../../domain/types.js";

const RECENT_PAYMENTS_LIMIT = 8;

export interface PageRequest extends NumberedPageRequest {
    appId?: string;
}

export interface MoneyTotal {
    currency: string;
    amountMinor: number;
}

export interface PaymentRow {
    orderId: string;
    appId: string;
    appName: string;
    planName: string | null;
    subscriberEmail: string | null;
    subscriberName: string | null;
    status: OrderStatus;
    amountMinor: number;
    currency: string;
    providerPaymentId: string | null;
    paidAt: Date | null;
    createdAt: Date;
}

export interface SubscriberRow {
    subscriberId: string;
    appId: string;
    appName: string;
    email: string;
    name: string | null;
    phone: string | null;
    externalId: string | null;
    createdAt: Date;
    planId: string | null;
    planName: string | null;
    amountMinor: number | null;
    currency: string | null;
    billingInterval: string | null;
    status: "active" | "expired" | "cancelled" | "none";
    source: "payment" | "manual" | null;
    currentPeriodStart: Date | null;
    currentPeriodEnd: Date | null;
}

export interface SubscriberPageRequest extends PageRequest {
    search?: string;
}

export interface AppRevenue {
    appId: string;
    appName: string;
    currency: string;
    amountMinor: number;
    payments: number;
}

export interface Overview {
    lifetimeVolume: MoneyTotal[];
    last30DaysVolume: MoneyTotal[];
    paidPayments: number;
    activeSubscriptions: number;
    subscribers: number;
    revenueByApp: AppRevenue[];
    recentPayments: PaymentRow[];
}

export async function buildOverview(dataSource: DataSource): Promise<Overview> {
    const [lifetimeVolume, last30DaysVolume, counts, revenueByApp, recentPayments] = await Promise.all([
        sumPaidVolume(dataSource, null),
        sumPaidVolume(dataSource, 30),
        countTotals(dataSource),
        sumRevenueByApp(dataSource),
        listPayments(dataSource, { page: 1, limit: RECENT_PAYMENTS_LIMIT }),
    ]);
    return { lifetimeVolume, last30DaysVolume, ...counts, revenueByApp, recentPayments: recentPayments.data };
}

export async function listPayments(
    dataSource: DataSource,
    { page, limit, appId, status }: PageRequest & { status?: OrderStatus },
): Promise<NumberedPage<PaymentRow>> {
    const filters = new SqlFilters();
    filters.add("o.app_id IS NOT NULL");
    filters.addParameter("o.app_id = $?", appId);
    filters.addParameter("o.status = $?", status);

    const [{ total }] = await dataSource.query(
        `SELECT count(*)::int AS total FROM billing_orders o ${filters.where()}`,
        filters.parameters,
    );
    const rows = await dataSource.query(
        `SELECT o.id AS "orderId", o.app_id AS "appId", a.name AS "appName", p.name AS "planName",
                o.subscriber_email AS "subscriberEmail", o.subscriber_name AS "subscriberName", o.status,
                o.amount_minor::float8 AS "amountMinor", o.currency, o.provider_payment_id AS "providerPaymentId",
                o.paid_at AS "paidAt", o.created_at AS "createdAt"
         FROM billing_orders o
         JOIN apps a ON a.id = o.app_id
         LEFT JOIN plans p ON p.id::text = o.plan_id
         ${filters.where()}
         ORDER BY o.created_at DESC
         LIMIT ${limit} OFFSET ${offsetOf({ page, limit })}`,
        filters.parameters,
    );
    return toNumberedPage(rows, { page, limit }, total);
}

export async function listSubscribers(
    dataSource: DataSource,
    { page, limit, appId, search }: SubscriberPageRequest,
): Promise<NumberedPage<SubscriberRow>> {
    const filters = new SqlFilters();
    filters.add("a.archived_at IS NULL");
    filters.addParameter("c.app_id = $?", appId);
    filters.addParameter("(c.email ILIKE $? OR c.external_id ILIKE $? OR c.name ILIKE $?)", search ? `%${escapeLikePattern(search)}%` : undefined);

    const fromClause = `FROM subscribers c
         JOIN apps a ON a.id = c.app_id
         LEFT JOIN subscriptions s ON s.subscriber_id = c.id
         LEFT JOIN plans p ON p.id = s.plan_id
         ${filters.where()}`;

    const [{ total }] = await dataSource.query(`SELECT count(*)::int AS total ${fromClause}`, filters.parameters);
    const rows = await dataSource.query(
        `SELECT c.id AS "subscriberId", c.app_id AS "appId", a.name AS "appName", c.email, c.name, c.phone,
                c.external_id AS "externalId", c.created_at AS "createdAt",
                p.id AS "planId", p.name AS "planName", p.amount_minor::float8 AS "amountMinor", p.currency,
                p.billing_interval AS "billingInterval", s.source,
                CASE
                    WHEN s.id IS NULL THEN 'none'
                    WHEN s.status = 'active' AND s.current_period_end <= now() THEN 'expired'
                    ELSE s.status
                END AS status,
                s.current_period_start AS "currentPeriodStart", s.current_period_end AS "currentPeriodEnd"
         ${fromClause}
         ORDER BY greatest(c.updated_at, s.updated_at) DESC NULLS LAST, c.created_at DESC
         LIMIT ${limit} OFFSET ${offsetOf({ page, limit })}`,
        filters.parameters,
    );
    return toNumberedPage(rows, { page, limit }, total);
}

export async function listSubscriberPayments(
    dataSource: DataSource,
    subscriberId: string,
    pageRequest: NumberedPageRequest,
): Promise<NumberedPage<PaymentRow>> {
    const [{ total }] = await dataSource.query(`SELECT count(*)::int AS total FROM billing_orders WHERE subscriber_id = $1`, [subscriberId]);
    const rows = await dataSource.query(
        `SELECT o.id AS "orderId", o.app_id AS "appId", a.name AS "appName", p.name AS "planName",
                o.subscriber_email AS "subscriberEmail", o.subscriber_name AS "subscriberName", o.status,
                o.amount_minor::float8 AS "amountMinor", o.currency, o.provider_payment_id AS "providerPaymentId",
                o.paid_at AS "paidAt", o.created_at AS "createdAt"
         FROM billing_orders o
         JOIN apps a ON a.id = o.app_id
         LEFT JOIN plans p ON p.id::text = o.plan_id
         WHERE o.subscriber_id = $1
         ORDER BY o.created_at DESC, o.id
         LIMIT ${pageRequest.limit} OFFSET ${offsetOf(pageRequest)}`,
        [subscriberId],
    );
    return toNumberedPage(rows, pageRequest, total);
}

async function sumPaidVolume(dataSource: DataSource, withinDays: number | null): Promise<MoneyTotal[]> {
    const periodFilter = withinDays === null ? "" : `AND paid_at >= now() - interval '${withinDays} days'`;
    return await dataSource.query(
        `SELECT currency, sum(amount_minor)::float8 AS "amountMinor"
         FROM billing_orders
         WHERE status = 'paid' AND app_id IS NOT NULL ${periodFilter}
         GROUP BY currency
         ORDER BY currency`,
    );
}

async function countTotals(dataSource: DataSource) {
    const [counts] = await dataSource.query(
        `SELECT
             (SELECT count(*)::int FROM billing_orders WHERE status = 'paid' AND app_id IS NOT NULL) AS "paidPayments",
             (SELECT count(*)::int FROM subscriptions WHERE status = 'active' AND current_period_end > now()) AS "activeSubscriptions",
             (SELECT count(*)::int FROM subscribers) AS subscribers`,
    );
    return counts as Pick<Overview, "paidPayments" | "activeSubscriptions" | "subscribers">;
}

async function sumRevenueByApp(dataSource: DataSource): Promise<AppRevenue[]> {
    return await dataSource.query(
        `SELECT a.id AS "appId", a.name AS "appName", o.currency,
                sum(o.amount_minor)::float8 AS "amountMinor", count(*)::int AS payments
         FROM billing_orders o
         JOIN apps a ON a.id = o.app_id
         WHERE o.status = 'paid'
         GROUP BY a.id, a.name, o.currency
         ORDER BY "amountMinor" DESC`,
    );
}

function escapeLikePattern(text: string): string {
    return text.replace(/[\\%_]/g, (character) => `\\${character}`);
}

class SqlFilters {
    private readonly conditions: string[] = [];
    readonly parameters: unknown[] = [];

    add(condition: string): void {
        this.conditions.push(condition);
    }

    addParameter(conditionWithPlaceholder: string, value: unknown): void {
        if (value === undefined) {
            return;
        }
        this.parameters.push(value);
        this.conditions.push(conditionWithPlaceholder.replaceAll("$?", `$${this.parameters.length}`));
    }

    where(): string {
        return this.conditions.length > 0 ? `WHERE ${this.conditions.join(" AND ")}` : "";
    }
}
