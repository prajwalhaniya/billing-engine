import type { DataSource } from "typeorm";
import type { BillingRepository, LockedOrder, NewBillingOrder } from "../domain/BillingRepository.js";
import { BillingError } from "../domain/errors.js";
import { buildCursorPage, type CursorPage, type CursorPageRequest } from "../domain/pagination.js";
import type { ProviderWebhookEvent } from "../providers/PaymentProvider.js";
import { BillingEvent } from "./entities/billingEventEntity.js";
import { BillingOrder } from "./entities/billingOrderEntity.js";

export class TypeOrmBillingRepository implements BillingRepository {
    constructor(private readonly dataSource: DataSource) {}

    async createOrder(newOrder: NewBillingOrder): Promise<BillingOrder> {
        const orders = this.dataSource.getRepository(BillingOrder);
        return await orders.save(orders.create({ ...newOrder, status: "created" }));
    }

    async findSubscriberOrder(orderId: string, subscriberId: string): Promise<BillingOrder | null> {
        return await this.dataSource.getRepository(BillingOrder).findOneBy({ id: orderId, subscriberId });
    }

    async listSubscriberOrders(subscriberId: string, { limit, after }: CursorPageRequest): Promise<CursorPage<BillingOrder>> {
        const query = this.dataSource
            .getRepository(BillingOrder)
            .createQueryBuilder("o")
            .addSelect("o.created_at::text", "position_created_at")
            .where("o.subscriber_id = :subscriberId", { subscriberId })
            .orderBy("o.created_at", "DESC")
            .addOrderBy("o.id", "DESC")
            .limit(limit + 1);
        if (after) {
            query.andWhere("(o.created_at, o.id) < (CAST(:createdAt AS timestamptz), CAST(:id AS uuid))", after);
        }

        const { entities, raw } = await query.getRawAndEntities<{ position_created_at: string }>();
        const ordersWithPosition = entities.map((order, index) => ({ order, createdAt: raw[index].position_created_at }));
        const page = buildCursorPage(ordersWithPosition, limit, ({ order, createdAt }) => ({ createdAt, id: order.id }));
        return { items: page.items.map(({ order }) => order), nextCursor: page.nextCursor };
    }

    async findPaidSubscriberOrders(subscriberId: string): Promise<BillingOrder[]> {
        return await this.dataSource.getRepository(BillingOrder).find({
            where: { subscriberId, status: "paid" },
            order: { paidAt: "ASC" },
        });
    }

    async findPaidOrdersByEmail(email: string): Promise<BillingOrder[]> {
        return await this.dataSource.getRepository(BillingOrder).find({
            where: { subscriberEmail: email, status: "paid" },
            order: { paidAt: "ASC" },
        });
    }

    async recordEvent(provider: string, event: ProviderWebhookEvent): Promise<BillingEvent> {
        const events = this.dataSource.getRepository(BillingEvent);

        await events
            .createQueryBuilder()
            .insert()
            .values({
                provider,
                providerEventId: event.providerEventId,
                providerEventName: event.providerEventName,
                eventType: event.type,
                providerOrderId: event.providerOrderId,
                providerPaymentId: event.providerPaymentId,
                payload: event.payload,
            })
            .orIgnore()
            .execute();

        return await events.findOneByOrFail({ provider, providerEventId: event.providerEventId });
    }

    async markEventProcessed(eventId: string, failureReason: string | null): Promise<void> {
        await this.dataSource
            .getRepository(BillingEvent)
            .update({ id: eventId }, { processedAt: new Date(), failureReason });
    }

    async withLockedOrder<T>(
        provider: string,
        providerOrderId: string,
        work: (locked: LockedOrder) => Promise<T>,
    ): Promise<T> {
        return await this.dataSource.transaction(async (transaction) => {
            const order = await transaction.findOne(BillingOrder, {
                where: { provider, providerOrderId },
                lock: { mode: "pessimistic_write" },
            });

            if (!order) {
                throw new BillingError(
                    "order_not_found",
                    `No billing order exists for ${provider} order ${providerOrderId}`,
                );
            }

            const save = async () => {
                await transaction.save(order);
            };
            return await work({ order, transaction, save });
        });
    }
}
