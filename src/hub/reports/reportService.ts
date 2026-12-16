import type { DataSource } from "typeorm";
import type { OrderStatus } from "../../domain/types.js";

const RECENT_PAYMENTS_LIMIT = 8;

export interface PageRequest {
    page: number;
    limit: number;
    appId?: string;
}

export interface Page<T> {
    data: T[];
    page: number;
    limit: number;
    total: number;
    totalPages: number;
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
    customerEmail: string | null;
    customerName: string | null;
    status: OrderStatus;
    amountMinor: number;
    currency: string;
    providerPaymentId: string | null;
    paidAt: Date | null;
    createdAt: Date;
}

export interface SubscriberRow {
    customerId: string;
    appId: string;
    appName: string;
    email: string;
    name: string | null;
    phone: string | null;
    externalId: string | null;
    planId: string;
    planName: string;
    amountMinor: number;
    currency: string;
    billingInterval: string;
    status: "active" | "expired" | "cancelled";
    currentPeriodStart: Date;
    currentPeriodEnd: Date;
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
    customers: number;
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
): Promise<Page<PaymentRow>> {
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
                o.customer_email AS "customerEmail", o.customer_name AS "customerName", o.status,
                o.amount_minor::float8 AS "amountMinor", o.currency, o.provider_payment_id AS "providerPaymentId",
                o.paid_at AS "paidAt", o.created_at AS "createdAt"
         FROM billing_orders o
         JOIN hub_apps a ON a.id = o.app_id
         LEFT JOIN hub_plans p ON p.id::text = o.plan_id
         ${filters.where()}
         ORDER BY o.created_at DESC
         LIMIT ${limit} OFFSET ${(page - 1) * limit}`,
        filters.parameters,
    );
    return toPage(rows, page, limit, total);
}

export async function listSubscribers(dataSource: DataSource, { page, limit, appId }: PageRequest): Promise<Page<SubscriberRow>> {
    const filters = new SqlFilters();
    filters.add("a.archived_at IS NULL");
    filters.addParameter("s.app_id = $?", appId);

    const fromClause = `FROM hub_subscriptions s
         JOIN hub_customers c ON c.id = s.customer_id
         JOIN hub_apps a ON a.id = s.app_id
         JOIN hub_plans p ON p.id = s.plan_id
         ${filters.where()}`;

    const [{ total }] = await dataSource.query(`SELECT count(*)::int AS total ${fromClause}`, filters.parameters);
    const rows = await dataSource.query(
        `SELECT c.id AS "customerId", s.app_id AS "appId", a.name AS "appName", c.email, c.name, c.phone,
                c.external_id AS "externalId", p.id AS "planId", p.name AS "planName",
                p.amount_minor::float8 AS "amountMinor", p.currency, p.billing_interval AS "billingInterval",
                CASE WHEN s.status = 'active' AND s.current_period_end <= now() THEN 'expired' ELSE s.status END AS status,
                s.current_period_start AS "currentPeriodStart", s.current_period_end AS "currentPeriodEnd"
         ${fromClause}
         ORDER BY s.updated_at DESC
         LIMIT ${limit} OFFSET ${(page - 1) * limit}`,
        filters.parameters,
    );
    return toPage(rows, page, limit, total);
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
             (SELECT count(*)::int FROM hub_subscriptions WHERE status = 'active' AND current_period_end > now()) AS "activeSubscriptions",
             (SELECT count(DISTINCT customer_id)::int FROM hub_subscriptions) AS customers`,
    );
    return counts as Pick<Overview, "paidPayments" | "activeSubscriptions" | "customers">;
}

async function sumRevenueByApp(dataSource: DataSource): Promise<AppRevenue[]> {
    return await dataSource.query(
        `SELECT a.id AS "appId", a.name AS "appName", o.currency,
                sum(o.amount_minor)::float8 AS "amountMinor", count(*)::int AS payments
         FROM billing_orders o
         JOIN hub_apps a ON a.id = o.app_id
         WHERE o.status = 'paid'
         GROUP BY a.id, a.name, o.currency
         ORDER BY "amountMinor" DESC`,
    );
}

function toPage<T>(rows: T[], page: number, limit: number, total: number): Page<T> {
    return { data: rows, page, limit, total, totalPages: Math.ceil(total / limit) };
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
        this.conditions.push(conditionWithPlaceholder.replace("$?", `$${this.parameters.length}`));
    }

    where(): string {
        return this.conditions.length > 0 ? `WHERE ${this.conditions.join(" AND ")}` : "";
    }
}
