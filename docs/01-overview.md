# Overview

## Function

billing-engine is a library for one-time payments. It operates in an Express 5 application that uses TypeORM and PostgreSQL.

billing-engine does these tasks:

- It creates payment orders with a payment provider.
- It stores each order in the database.
- It gets webhook events from the payment provider.
- It verifies the signature of each webhook event.
- It changes the status of the order.
- It calls your hook functions when a payment succeeds, fails, or gets a refund.

Your application does one task. It decides what the customer gets after a payment. For example, it changes the tier of the user.

## Terms

These documents use these terms. Each term has only one meaning.

| Term | Meaning |
|---|---|
| Host application | Your Express application that installs billing-engine. |
| Payment provider | The external payment company, for example Razorpay. Other documents can call this a "payment partner". |
| Adapter | A class that connects billing-engine to one payment provider. The class implements the `PaymentProvider` interface. |
| Plan | A product that a customer can buy. A plan has an amount and a currency. |
| Order | One attempt by one customer to buy one plan. billing-engine stores each order in the `billing_orders` table. |
| Event | One webhook message from a payment provider. billing-engine stores each event in the `billing_events` table. |
| Hook | A function in the host application. billing-engine calls the hook when the status of an order changes. |
| Minor unit | The smallest unit of a currency. For INR, the minor unit is the paisa. 100 paise are equal to 1 rupee. |
| Customer ID | The identifier of the user in the host application. |

## Parts

billing-engine has five parts:

| Part | Location | Function |
|---|---|---|
| Engine factory | `src/createBillingEngine.ts` | Connects all the parts. This is the main entry point. |
| Domain | `src/domain/` | Contains the business rules. This part does not know the payment provider. |
| Adapters | `src/providers/` | Contains one directory for each payment provider. |
| Data access | `src/data-access/` | Contains the TypeORM entities, the repository, and the database schema. |
| HTTP entry points | `src/entry-points/http/` | Contains the Express routers and the error handler. |

The `billing-engine` command-line tool is in `src/cli/`. It creates the start files in the host application.

## Payment flow

1. The customer selects a plan in the frontend.
2. The frontend sends the plan ID to `POST /api/billing/orders`.
3. billing-engine finds the amount of the plan in the configuration.
4. billing-engine creates an order with the payment provider.
5. billing-engine stores the order with the status `created`.
6. The frontend opens the checkout widget of the payment provider.
7. The customer pays.
8. The payment provider sends a webhook event to `POST /webhooks/<provider>`.
9. billing-engine verifies the signature and stores the event.
10. billing-engine locks the order row and changes the status to `paid`.
11. billing-engine calls the `onPaymentSucceeded` hook in the same database transaction.
12. The frontend reads `GET /api/billing/orders/:orderId` until the status is `paid`.

The webhook event is the source of truth. Do not use the checkout widget result to give access to the customer.

## Order status

An order has one of four statuses:

| Status | Meaning |
|---|---|
| `created` | billing-engine created the order. The customer did not pay yet. |
| `paid` | The payment provider confirmed the full payment. |
| `failed` | The last payment attempt failed. The customer can try again with the same order. |
| `refunded` | The payment provider returned the full amount to the customer. |

These status changes are possible:

- `created` to `paid`
- `created` to `failed`
- `failed` to `paid`
- `paid` to `refunded`

billing-engine ignores all other status changes.
