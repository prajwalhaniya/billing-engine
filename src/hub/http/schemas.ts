import { z } from "zod";
import { MIN_PASSWORD_LENGTH } from "../auth/passwords.js";
import { BILLING_INTERVALS } from "../subscriptions/billingPeriods.js";

const ORDER_STATUSES = ["created", "paid", "failed", "refunded"] as const;

export const IdParams = z.object({ id: z.uuid() });

export const Credentials = z.object({
    username: z.string().trim().min(3).max(64),
    password: z.string().min(1).max(200),
});

export const SetupBody = Credentials.extend({
    password: z.string().min(MIN_PASSWORD_LENGTH, `Use at least ${MIN_PASSWORD_LENGTH} characters`).max(200),
});

const CallbackUrl = z
    .union([z.url({ protocol: /^https?$/ }), z.literal(""), z.null()])
    .transform((url) => url || null);

export const CreateAppBody = z.object({
    name: z.string().trim().min(1).max(100),
    domain: z.string().trim().min(1).max(255),
    callbackUrl: CallbackUrl.optional().transform((url) => url ?? null),
});

const optionalPageText = (maxLength: number) =>
    z
        .string()
        .trim()
        .max(maxLength)
        .nullish()
        .transform((text) => text || null);

export const UpdateAppBody = z.object({
    name: z.string().trim().min(1).max(100).optional(),
    domain: z.string().trim().min(1).max(255).optional(),
    callbackUrl: CallbackUrl.optional(),
    pricingHeadline: optionalPageText(120).optional(),
    pricingSubtitle: optionalPageText(300).optional(),
});

export const MAX_PLAN_FEATURES = 20;
export const MAX_PLAN_FEATURE_LENGTH = 120;

const PlanFields = {
    name: z.string().trim().min(1).max(100),
    amountMinor: z.number().int().positive(),
    currency: z
        .string()
        .trim()
        .length(3)
        .transform((currency) => currency.toUpperCase()),
    billingInterval: z.enum(BILLING_INTERVALS),
    features: z
        .array(z.string().trim().min(1).max(MAX_PLAN_FEATURE_LENGTH))
        .max(MAX_PLAN_FEATURES, `Use at most ${MAX_PLAN_FEATURES} features`),
};

export const CreatePlanBody = z.object({ ...PlanFields, features: PlanFields.features.default([]) });

export const UpdatePlanBody = z.object(PlanFields).partial().extend({ isActive: z.boolean().optional() });

export const PageQuery = z.object({
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(25),
    appId: z.uuid().optional(),
});

export const PaymentsQuery = PageQuery.extend({ status: z.enum(ORDER_STATUSES).optional() });

const optionalText = z
    .string()
    .trim()
    .max(500)
    .nullish()
    .transform((text) => text || null);

export const InvoiceSettingsBody = z.object({
    businessName: optionalText,
    businessEmail: optionalText,
    businessPhone: optionalText,
    businessWebsite: optionalText,
    addressLine1: optionalText,
    addressLine2: optionalText,
    city: optionalText,
    state: optionalText,
    country: optionalText,
    postalCode: optionalText,
    taxName: optionalText,
    taxNumber: optionalText,
    footerNote: optionalText,
});

export const CheckoutCustomer = z.object({
    email: z.email().max(254),
    name: z.string().trim().min(1).max(200).optional(),
    phone: z
        .string()
        .trim()
        .regex(/^\+?[0-9 -]{7,20}$/, "Use digits, spaces, dashes and an optional leading +")
        .optional(),
    externalId: z.string().trim().min(1).max(200).optional(),
});

export const ApiCheckoutBody = z.object({
    planId: z.uuid(),
    customer: CheckoutCustomer,
});

export const HostedCheckoutBody = CheckoutCustomer.omit({ externalId: true }).extend({ planId: z.uuid() });

export const SubscriptionQuery = z.union([
    z.object({ email: z.email() }),
    z.object({ externalId: z.string().trim().min(1).max(200) }),
]);
