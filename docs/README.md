# billing-engine documentation

These documents tell you how to install, configure, operate, and extend billing-engine.

## Document list

| Document | Type | Content |
|---|---|---|
| [01-overview.md](01-overview.md) | Description | The function of billing-engine, its parts, and the terms in these documents |
| [02-installation.md](02-installation.md) | Procedure | Install billing-engine in a host application |
| [03-configuration.md](03-configuration.md) | Reference | All options for `createBillingEngine` |
| [04-http-api.md](04-http-api.md) | Reference | The HTTP endpoints, the request bodies, and the responses |
| [05-frontend-checkout.md](05-frontend-checkout.md) | Procedure | Connect a frontend to the checkout endpoints |
| [06-webhooks.md](06-webhooks.md) | Description and procedure | Configure webhooks and learn how billing-engine processes events |
| [07-add-payment-provider.md](07-add-payment-provider.md) | Procedure | Add a new payment provider |
| [08-migrate-linktracker.md](08-migrate-linktracker.md) | Procedure | Replace the linkTracker Razorpay code with billing-engine |
| [09-troubleshooting.md](09-troubleshooting.md) | Reference | Problems, causes, and corrective actions |
| [10-development.md](10-development.md) | Procedure | Build and test billing-engine |
| [11-customer-queries.md](11-customer-queries.md) | Reference and procedure | Query customers, subscriptions, and orders, and find if an email address is a paid customer |
| [12-self-hosted-hub.md](12-self-hosted-hub.md) | Description, procedure, and reference | Operate your own payment service for all of your applications, with one dashboard |
| [13-integrate-your-application.md](13-integrate-your-application.md) | Procedure and reference | Connect your application to the hub: checkout, access checks, and callback events |

## Writing standard

These documents use ASD-STE100 Simplified Technical English (STE). If you change a document, obey these rules:

1. Write one instruction in each procedural sentence.
2. Write the instruction in the imperative (command) form.
3. Do not write more than 20 words in a procedural sentence.
4. Do not write more than 25 words in a descriptive sentence.
5. Use the active voice.
6. Use only the simple tenses: present, past, and future.
7. Do not use the "-ing" form of a verb, except in a technical name.
8. Use one word for one meaning. Use the terms in [01-overview.md](01-overview.md#terms).
9. Do not write more than six sentences in a paragraph.
10. Write a warning or a caution before the step that it applies to.
11. Start a warning or a caution with a command. Then give the reason.

Technical names stay as they are in the code, for example `createBillingEngine` and `billing_orders`.
