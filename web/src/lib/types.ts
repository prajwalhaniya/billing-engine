export type BillingInterval = "monthly" | "yearly";
export type OrderStatus = "created" | "paid" | "failed" | "refunded";
export type SubscriberStatus = "active" | "expired" | "cancelled" | "none";
export type SubscriptionSource = "payment" | "manual";

export interface Session {
    authenticated: boolean;
    needsSetup: boolean;
    username: string | null;
}

export interface AppSummary {
    id: string;
    name: string;
    domain: string;
    callbackUrl: string | null;
    createdAt: string;
}

export interface ApiKeySummary {
    keyId: string;
    createdAt: string;
    lastUsedAt: string | null;
}

export interface AppDetails extends AppSummary {
    webhookSecret: string;
    pricingHeadline: string | null;
    pricingSubtitle: string | null;
    apiKey: ApiKeySummary | null;
    pricingPageUrl: string;
    webhookUrl: string;
}

export interface Plan {
    id: string;
    appId: string;
    name: string;
    amountMinor: number;
    currency: string;
    billingInterval: BillingInterval;
    features: string[];
    isActive: boolean;
    createdAt: string;
}

export interface Page<T> {
    data: T[];
    page: number;
    limit: number;
    total: number;
    totalPages: number;
}

export interface Payment {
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
    paidAt: string | null;
    createdAt: string;
}

export interface SubscriberRow {
    subscriberId: string;
    appId: string;
    appName: string;
    email: string;
    name: string | null;
    phone: string | null;
    externalId: string | null;
    createdAt: string;
    planId: string | null;
    planName: string | null;
    amountMinor: number | null;
    currency: string | null;
    billingInterval: BillingInterval | null;
    status: SubscriberStatus;
    source: SubscriptionSource | null;
    currentPeriodStart: string | null;
    currentPeriodEnd: string | null;
}

export interface SubscriberProfile {
    id: string;
    appId: string;
    appName: string;
    externalId: string | null;
    email: string;
    name: string | null;
    phone: string | null;
    createdAt: string;
}

export interface Subscription {
    status: SubscriberStatus;
    planId: string | null;
    planName: string | null;
    features: string[];
    currentPeriodStart: string | null;
    currentPeriodEnd: string | null;
    source: SubscriptionSource | null;
    cancelledAt: string | null;
}

export interface SubscriptionChange {
    action: "activated" | "renewed" | "granted" | "cancelled" | "refunded";
    actor: "payment" | "admin" | "app";
    actorName: string | null;
    planId: string;
    currentPeriodEnd: string;
    orderId: string | null;
    note: string | null;
    createdAt: string;
}

export interface SubscriberDetail {
    subscriber: SubscriberProfile;
    subscription: Subscription;
}

export interface MoneyTotal {
    currency: string;
    amountMinor: number;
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
    recentPayments: Payment[];
}

export interface InvoiceSettings {
    businessName: string | null;
    businessEmail: string | null;
    businessPhone: string | null;
    businessWebsite: string | null;
    addressLine1: string | null;
    addressLine2: string | null;
    city: string | null;
    state: string | null;
    country: string | null;
    postalCode: string | null;
    taxName: string | null;
    taxNumber: string | null;
    footerNote: string | null;
}
