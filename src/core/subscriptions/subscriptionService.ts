import { In, IsNull, type DataSource, type EntityManager } from "typeorm";
import { offsetOf, toNumberedPage, type NumberedPage, type NumberedPageRequest } from "../../domain/pagination.js";
import { enqueueAppEvent, type AppEventType } from "../appEvents.js";
import { PlanEntity } from "../entities/planEntity.js";
import { SubscriberEntity } from "../entities/subscriberEntity.js";
import { SubscriptionChangeEntity, type SubscriptionActorType, type SubscriptionChangeAction } from "../entities/subscriptionChangeEntity.js";
import { SubscriptionEntity, type SubscriptionSource } from "../entities/subscriptionEntity.js";
import { notFound } from "../errors.js";
import { describeSubscriber } from "../subscribers/subscriberService.js";
import { effectiveSubscriptionStatus, nextSubscriptionPeriod, type EffectiveSubscriptionStatus } from "./billingPeriods.js";

export interface PaidOrder {
    orderId: string;
    appId: string;
    subscriberId: string;
    planId: string;
    paidAt: Date;
    eventDetails: Record<string, unknown>;
}

export type SubscriptionActor = { type: "payment" } | { type: "app" } | { type: "admin"; name: string };

export interface GrantRequest {
    planId: string;
    endsAt: Date;
    note?: string | null;
}

export interface SubscriptionView {
    status: EffectiveSubscriptionStatus | "none";
    planId: string | null;
    planName: string | null;
    features: string[];
    currentPeriodStart: Date | null;
    currentPeriodEnd: Date | null;
    source: SubscriptionSource | null;
    cancelledAt: Date | null;
}

export interface SubscriptionChangeView {
    action: SubscriptionChangeAction;
    actor: SubscriptionActorType;
    actorName: string | null;
    planId: string;
    currentPeriodEnd: Date;
    orderId: string | null;
    note: string | null;
    createdAt: Date;
}

interface ChangeRecord {
    action: SubscriptionChangeAction;
    actor: SubscriptionActor;
    orderId?: string | null;
    note?: string | null;
}

const NO_SUBSCRIPTION: SubscriptionView = {
    status: "none",
    planId: null,
    planName: null,
    features: [],
    currentPeriodStart: null,
    currentPeriodEnd: null,
    source: null,
    cancelledAt: null,
};

const PAYMENT_ACTOR: SubscriptionActor = { type: "payment" };

export async function applyPaidOrder(transaction: EntityManager, paidOrder: PaidOrder): Promise<void> {
    const plan = await transaction.findOneByOrFail(PlanEntity, { id: paidOrder.planId });
    const subscriber = await transaction.findOneByOrFail(SubscriberEntity, { id: paidOrder.subscriberId });
    const existing = await lockSubscription(transaction, subscriber.id);

    const period = nextSubscriptionPeriod(existing, plan.id, plan.billingInterval, paidOrder.paidAt);
    const isRenewal = existing !== null && period.startsAt.getTime() === existing.currentPeriodStart.getTime();
    const subscription = await saveSubscription(transaction, existing, {
        appId: paidOrder.appId,
        subscriberId: subscriber.id,
        planId: plan.id,
        status: "active",
        currentPeriodStart: period.startsAt,
        currentPeriodEnd: period.endsAt,
        lastOrderId: paidOrder.orderId,
        source: "payment",
        cancelledAt: null,
    });

    await recordChange(transaction, subscription, {
        action: isRenewal ? "renewed" : "activated",
        actor: PAYMENT_ACTOR,
        orderId: paidOrder.orderId,
    });
    await notifyApp(transaction, "subscription.activated", subscription, plan, subscriber, paidOrder.eventDetails);
}

export async function revokeForRefundedOrder(transaction: EntityManager, orderId: string): Promise<void> {
    const subscription = await transaction.findOne(SubscriptionEntity, {
        where: { lastOrderId: orderId, status: "active" },
        lock: { mode: "pessimistic_write" },
    });
    if (!subscription) {
        return;
    }
    await cancel(transaction, subscription, { action: "refunded", actor: PAYMENT_ACTOR, orderId });
}

export async function grantSubscription(
    dataSource: DataSource,
    subscriber: SubscriberEntity,
    { planId, endsAt, note }: GrantRequest,
    actor: SubscriptionActor,
): Promise<SubscriptionView> {
    return await dataSource.transaction(async (transaction) => {
        const plan = await findGrantablePlan(transaction, subscriber.appId, planId);
        const existing = await lockSubscription(transaction, subscriber.id);
        const now = new Date();

        const keepsRunningPeriod =
            existing !== null && existing.status === "active" && existing.planId === plan.id && existing.currentPeriodEnd > now;
        const subscription = await saveSubscription(transaction, existing, {
            appId: subscriber.appId,
            subscriberId: subscriber.id,
            planId: plan.id,
            status: "active",
            currentPeriodStart: keepsRunningPeriod ? existing.currentPeriodStart : now,
            currentPeriodEnd: endsAt,
            lastOrderId: null,
            source: "manual",
            cancelledAt: null,
        });

        await recordChange(transaction, subscription, { action: "granted", actor, note });
        await notifyApp(transaction, "subscription.granted", subscription, plan, subscriber, { grantedBy: actor.type });
        return toView(subscription, plan, now);
    });
}

export async function cancelSubscription(
    dataSource: DataSource,
    subscriber: SubscriberEntity,
    actor: SubscriptionActor,
    note?: string | null,
): Promise<SubscriptionView> {
    return await dataSource.transaction(async (transaction) => {
        const subscription = await lockSubscription(transaction, subscriber.id);
        if (!subscription) {
            throw notFound(`Subscription of subscriber ${subscriber.externalId ?? subscriber.id}`);
        }
        if (subscription.status === "active") {
            await cancel(transaction, subscription, { action: "cancelled", actor, note });
        }
        const plan = await transaction.findOneByOrFail(PlanEntity, { id: subscription.planId });
        return toView(subscription, plan, new Date());
    });
}

export async function findSubscriptionView(
    dataSource: DataSource,
    subscriber: SubscriberEntity | null,
    now = new Date(),
): Promise<SubscriptionView> {
    if (!subscriber) {
        return NO_SUBSCRIPTION;
    }
    const subscription = await dataSource.getRepository(SubscriptionEntity).findOne({
        where: { subscriberId: subscriber.id },
        relations: { plan: true },
    });
    if (!subscription?.plan) {
        return NO_SUBSCRIPTION;
    }
    return toView(subscription, subscription.plan, now);
}

export async function findSubscriptionViews(
    dataSource: DataSource,
    subscribers: SubscriberEntity[],
    now = new Date(),
): Promise<Map<string, SubscriptionView>> {
    const subscriptions = await dataSource.getRepository(SubscriptionEntity).find({
        where: { subscriberId: In(subscribers.map((subscriber) => subscriber.id)) },
        relations: { plan: true },
    });
    const viewsBySubscriberId = new Map(subscribers.map((subscriber) => [subscriber.id, NO_SUBSCRIPTION]));
    for (const subscription of subscriptions) {
        if (subscription.plan) {
            viewsBySubscriberId.set(subscription.subscriberId, toView(subscription, subscription.plan, now));
        }
    }
    return viewsBySubscriberId;
}

export async function listSubscriptionChanges(
    dataSource: DataSource,
    subscriberId: string,
    pageRequest: NumberedPageRequest,
): Promise<NumberedPage<SubscriptionChangeView>> {
    const [changes, total] = await dataSource.getRepository(SubscriptionChangeEntity).findAndCount({
        where: { subscription: { subscriberId } },
        order: { createdAt: "DESC", id: "ASC" },
        skip: offsetOf(pageRequest),
        take: pageRequest.limit,
    });
    const views = changes.map(({ action, actor, actorName, planId, currentPeriodEnd, orderId, note, createdAt }) => ({
        action,
        actor,
        actorName,
        planId,
        currentPeriodEnd,
        orderId,
        note,
        createdAt,
    }));
    return toNumberedPage(views, pageRequest, total);
}

async function cancel(transaction: EntityManager, subscription: SubscriptionEntity, change: ChangeRecord): Promise<void> {
    subscription.status = "cancelled";
    subscription.cancelledAt = new Date();
    await transaction.save(subscription);
    await recordChange(transaction, subscription, change);

    const plan = await transaction.findOneByOrFail(PlanEntity, { id: subscription.planId });
    const subscriber = await transaction.findOneByOrFail(SubscriberEntity, { id: subscription.subscriberId });
    const reason = change.action === "refunded" ? "refund" : change.actor.type;
    await notifyApp(transaction, "subscription.cancelled", subscription, plan, subscriber, { reason, orderId: change.orderId ?? null });
}

async function lockSubscription(transaction: EntityManager, subscriberId: string): Promise<SubscriptionEntity | null> {
    return await transaction.findOne(SubscriptionEntity, { where: { subscriberId }, lock: { mode: "pessimistic_write" } });
}

async function saveSubscription(
    transaction: EntityManager,
    existing: SubscriptionEntity | null,
    fields: Omit<SubscriptionEntity, "id" | "createdAt" | "updatedAt">,
): Promise<SubscriptionEntity> {
    const subscription = existing ?? transaction.create(SubscriptionEntity);
    Object.assign(subscription, fields);
    return await transaction.save(subscription);
}

async function findGrantablePlan(transaction: EntityManager, appId: string, planId: string): Promise<PlanEntity> {
    const plan = await transaction.findOneBy(PlanEntity, { id: planId, appId, archivedAt: IsNull() });
    if (!plan) {
        throw notFound(`Plan ${planId}`);
    }
    return plan;
}

async function recordChange(transaction: EntityManager, subscription: SubscriptionEntity, change: ChangeRecord): Promise<void> {
    await transaction.insert(SubscriptionChangeEntity, {
        subscriptionId: subscription.id,
        action: change.action,
        actor: change.actor.type,
        actorName: change.actor.type === "admin" ? change.actor.name : null,
        planId: subscription.planId,
        currentPeriodEnd: subscription.currentPeriodEnd,
        orderId: change.orderId ?? null,
        note: change.note ?? null,
    });
}

async function notifyApp(
    transaction: EntityManager,
    type: AppEventType,
    subscription: SubscriptionEntity,
    plan: PlanEntity,
    subscriber: SubscriberEntity,
    details: Record<string, unknown>,
): Promise<void> {
    await enqueueAppEvent(transaction, subscription.appId, type, {
        planId: plan.id,
        ...details,
        subscriber: describeSubscriber(subscriber),
        plan: { id: plan.id, name: plan.name, billingInterval: plan.billingInterval, features: plan.features },
        subscription: {
            status: subscription.status,
            source: subscription.source,
            currentPeriodStart: subscription.currentPeriodStart.toISOString(),
            currentPeriodEnd: subscription.currentPeriodEnd.toISOString(),
        },
    });
}

function toView(subscription: SubscriptionEntity, plan: PlanEntity, now: Date): SubscriptionView {
    return {
        status: effectiveSubscriptionStatus(subscription.status, subscription.currentPeriodEnd, now),
        planId: subscription.planId,
        planName: plan.name,
        features: plan.features,
        currentPeriodStart: subscription.currentPeriodStart,
        currentPeriodEnd: subscription.currentPeriodEnd,
        source: subscription.source,
        cancelledAt: subscription.cancelledAt,
    };
}
