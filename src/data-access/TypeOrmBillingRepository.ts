import type { DataSource } from "typeorm";
import type { BillingRepository, LockedOrder, NewBillingOrder } from "../domain/BillingRepository.js";
import { BillingError } from "../domain/errors.js";
import type { ProviderWebhookEvent } from "../providers/PaymentProvider.js";
import { BillingEvent, BillingOrder } from "./entities.js";

export class TypeOrmBillingRepository implements BillingRepository {
    constructor(private readonly dataSource: DataSource) {}

    async createOrder(newOrder: NewBillingOrder): Promise<BillingOrder> {
        const orders = this.dataSource.getRepository(BillingOrder);
        return await orders.save(orders.create({ ...newOrder, status: "created" }));
    }

    async findCustomerOrder(orderId: string, customerId: string): Promise<BillingOrder | null> {
        return await this.dataSource.getRepository(BillingOrder).findOneBy({ id: orderId, customerId });
    }

    async listCustomerOrders(customerId: string, limit: number): Promise<BillingOrder[]> {
        return await this.dataSource.getRepository(BillingOrder).find({
            where: { customerId },
            order: { createdAt: "DESC" },
            take: limit,
        });
    }

    async findPaidCustomerOrders(customerId: string): Promise<BillingOrder[]> {
        return await this.dataSource.getRepository(BillingOrder).find({
            where: { customerId, status: "paid" },
            order: { paidAt: "ASC" },
        });
    }

    async findPaidOrdersByEmail(email: string): Promise<BillingOrder[]> {
        return await this.dataSource.getRepository(BillingOrder).find({
            where: { customerEmail: email, status: "paid" },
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
