import { ApiKeyEntity } from "./apiKeyEntity.js";
import { AppEntity } from "./appEntity.js";
import { AdminEntity } from "./adminEntity.js";
import { InvoiceSettingsEntity } from "./invoiceSettingsEntity.js";
import { JobEntity } from "./jobEntity.js";
import { PlanEntity } from "./planEntity.js";
import { SubscriberEntity } from "./subscriberEntity.js";
import { SubscriptionChangeEntity } from "./subscriptionChangeEntity.js";
import { SubscriptionEntity } from "./subscriptionEntity.js";

export const serverEntities = [
    AdminEntity,
    AppEntity,
    PlanEntity,
    ApiKeyEntity,
    SubscriberEntity,
    SubscriptionEntity,
    SubscriptionChangeEntity,
    InvoiceSettingsEntity,
    JobEntity,
];
