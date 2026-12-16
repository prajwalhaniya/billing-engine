# billing-engine

**One billing backend for all of your software.**

billing-engine is an open-source subscription and payment hub. You operate it on your own server. Use it to sell plans in all of your applications. See all payments and customers in one dashboard.

## Why billing-engine

When you make more than one product, you must add payments to each product again. Each product needs a checkout, a webhook handler, invoices, and a list of paid customers. billing-engine does this work one time for all of your products.

## Features

| Feature | Description |
|---|---|
| One dashboard for all products | See the revenue, the payments, and the customers of all of your applications in one place. |
| Fast integration | Share a hosted pricing page. Or use three API calls from any programming language. |
| Your money and your data | Payments go directly to your own Razorpay account. All other data stays in your own PostgreSQL database. |
| Reliable events | billing-engine verifies each webhook and ignores duplicate events. It sends signed events to your applications and tries again if a delivery fails. |
| Automatic invoices | Each customer gets an invoice by email, with your business details and GST number. |
| Simple operation | billing-engine is one Node.js process and one PostgreSQL database. It needs no other services. |

## How it works

1. You connect your Razorpay account one time.
2. You add each of your applications as an app. Each app gets its own plans, API key, and pricing page.
3. A customer pays on the pricing page, or in your application.
4. Razorpay sends the payment event to billing-engine.
5. billing-engine gives access to the customer, sends the invoice, and sends an event to your application.
6. Your application asks billing-engine if a customer has access.

## Current limits

- billing-engine does not process payments itself. Razorpay processes the payments.
- Renewal is manual. The customer pays again for each new period. Automatic renewal is not available yet.

The full documentation is in [`docs/`](docs/README.md). All documents use ASD-STE100 Simplified Technical English.

## Modes

billing-engine has two modes:

| Mode | Use it when | Start here |
|---|---|---|
| Self-hosted hub | You have many applications. You want one payment service and one dashboard for all of them. | [docs/12-self-hosted-hub.md](docs/12-self-hosted-hub.md) |
| Library | You have one Express application. You want payments inside that application. | The library quick start below |

## Self-hosted hub quick start

1. Install Node.js 20 or higher, Yarn 1, and PostgreSQL 13 or higher.
2. Copy `.env.example` to `.env`.
3. Set `DATABASE_URL`, `PUBLIC_URL`, `SESSION_SECRET`, and the three `RAZORPAY_*` variables.
4. Start the hub:

    ```bash
    ./start.sh prod
    ```

5. Open `PUBLIC_URL` and create the admin account.
6. Create an app and a plan. Then share the pricing page, or call the `/v1` API from your application.
7. Connect your application. Refer to [docs/13-integrate-your-application.md](docs/13-integrate-your-application.md).

For development, run `./start.sh`. It starts the backend and the dashboard together. Open `http://127.0.0.1:5173`. Press **Ctrl+C** to stop both.

Refer to [docs/12-self-hosted-hub.md](docs/12-self-hosted-hub.md) for all procedures.

## Library quick start

In library mode, billing-engine operates inside one Express 5 application that uses TypeORM and PostgreSQL. It creates payment orders, verifies webhook events, and calls your hook functions. Your application decides what the customer gets after a payment.

Do these steps in the root directory of your application.

1. Add the package:

    ```bash
    yarn add billing-engine
    ```

2. Create the start files:

    ```bash
    npx billing-engine init
    ```

    This command creates `src/billing/billing.ts` and `src/billing/billing-tables.sql`. It also adds the Razorpay variable names to `.env.example`.

3. Create the database tables:

    ```bash
    psql "$DATABASE_URL" -f src/billing/billing-tables.sql
    ```

4. Add the billing entities to your TypeORM `DataSource`:

    ```ts
    import { billingEntities } from "billing-engine";

    entities: [User, ...billingEntities],
    ```

5. Mount the webhook router before `express.json()`:

    ```ts
    import { billing } from "./billing/billing.js";

    app.use("/webhooks", billing.webhookRouter);
    app.use(express.json());
    ```

6. Mount the checkout router after your authentication middleware:

    ```ts
    app.use("/api/billing", verifyRequest(), billing.checkoutRouter);
    ```

7. Set these environment variables:
    - `RAZORPAY_KEY_ID`
    - `RAZORPAY_KEY_SECRET`
    - `RAZORPAY_WEBHOOK_SECRET`

8. Start the application with `node -r dotenv/config`.

9. In the Razorpay dashboard, set the webhook URL to `https://<your-host>/webhooks/razorpay`.

10. Select these webhook events: `payment.authorized`, `payment.captured`, `payment.failed`, `order.paid`, and `refund.processed`.

CAUTION: Mount the webhook router before `express.json()`. If `express.json()` reads the body first, billing-engine cannot verify the signature. If your application must parse JSON first, keep the raw body on `req.rawBody`.

CAUTION: Do not call `dotenv.config()` in `server.ts` to load the Razorpay variables. ES modules import `billing.ts` before that call, so the variables are not set.

If you use TypeORM migrations, do not use the SQL file. Add `...billingMigrations` to the `migrations` list of your `DataSource`.

Refer to [docs/02-installation.md](docs/02-installation.md) for the full procedure.

## Command-line tool

| Command | Function |
|---|---|
| `npx billing-engine init` | Creates the start files. |
| `npx billing-engine sql` | Writes the database schema to the standard output. |

The `init` command has these options:

| Option | Default | Function |
|---|---|---|
| `--provider <name>` | `razorpay` | Selects the payment provider. |
| `--out <directory>` | `src/billing` | Sets the directory for the new files. |
| `--data-source <path>` | `../dal/dataSource.js` | Sets the import path of your `DataSource`. |
| `--force` | Not set | Replaces the files if they exist. |

## Configuration

Write the configuration in `src/billing/billing.ts`:

```ts
export const billing = createBillingEngine({
    dataSource: AppDataSource,
    providers: [RazorpayProvider.fromEnv()],
    plans: {
        pro: { amountMinor: 1499, currency: "INR", durationDays: 30 },
        premium: { amountMinor: 9999, currency: "INR", durationDays: 365 },
    },
    resolveCustomer: (request) => request.user && { id: request.user.userId, email: request.user.email },
    hooks: {
        async onPaymentSucceeded({ order, transaction }) {
            await transaction.update(User, { id: order.customerId }, { tier: TIER_BY_PLAN[order.planId] });
        },
        async onPaymentFailed({ order, transaction }) {},
        async onPaymentRefunded({ order, transaction, refundedAmountMinor }) {},
    },
    logger,
    captureAuthorizedPayments: false,
});
```

| Option | Function |
|---|---|
| `providers` | The payment provider adapters. The first adapter is the default. |
| `plans` | The products. Write each amount in minor units, for example paise. |
| `resolveCustomer` | Returns the ID and the email address of the signed-in user. The email address is necessary. |
| `hooks` | The functions that billing-engine calls after a status change. |
| `logger` | Optional. Any logger with `info`, `warn`, and `error` methods, for example winston. |
| `captureAuthorizedPayments` | Optional. Set it to `true` only if automatic capture is off in Razorpay. |

Each hook gets a TypeORM `transaction`. The transaction holds a lock on the order row. Your changes and the status change commit together.

If a hook throws an error, the transaction rolls back. The payment provider then sends the event again.

CAUTION: Use the `transaction` parameter for all database changes in a hook. If you use a different connection, the changes do not roll back after an error.

Refer to [docs/03-configuration.md](docs/03-configuration.md) for all options.

## HTTP API

| Method | Path | Request | Response |
|---|---|---|---|
| `GET` | `/api/billing/plans` | None | `200 { plans }` |
| `POST` | `/api/billing/orders` | `{ planId, provider? }` | `201 { orderId, amountMinor, currency, checkoutParams }` |
| `GET` | `/api/billing/orders/:orderId` | None | `200 { orderId, status, planId, amountMinor, paidAt, ... }` |
| `POST` | `/webhooks/:provider` | The provider event | `200 { status, eventType }` |

The client sends only the plan ID. The amount always comes from `plans`.

Only the customer who created an order can read it.

Each error has an HTTP status code and this body: `{ error: { code, message } }`.

For Razorpay, `checkoutParams` contains `key`, `order_id`, `amount`, and `currency`. Give these values to the checkout widget:

```js
const checkout = await api.post("/api/billing/orders", { planId: "pro" });
new Razorpay({ ...checkout.checkoutParams, handler: () => waitForPayment(checkout.orderId) }).open();
```

The webhook event is the source of truth. After the checkout, read `GET /api/billing/orders/:orderId` until the status is `paid`.

CAUTION: Do not give access to the customer from the Razorpay `handler` function. The handler runs in the browser, and a customer can change it.

Refer to [docs/04-http-api.md](docs/04-http-api.md) and [docs/05-frontend-checkout.md](docs/05-frontend-checkout.md).

## Operation

billing-engine obeys these rules:

| Subject | Rule |
|---|---|
| Signatures | billing-engine calculates an HMAC-SHA256 signature from the raw body. It compares the signatures with a timing-safe function. |
| Duplicate events | billing-engine stores each event one time in `billing_events`. If an event arrives again, the response status is `duplicate`. |
| Two success events | Razorpay sends `order.paid` and `payment.captured` for one payment. billing-engine calls `onPaymentSucceeded` only one time. |
| Amount check | If the paid amount is different from the order amount, billing-engine does not apply the payment. It records the cause in `failure_reason`. |
| Unknown orders | If no order has the provider order ID, billing-engine records the event and skips it. |
| Payment retry | A failed order can change to `paid` when the customer pays again. |
| Refunds | A full refund changes the order to `refunded`. A partial refund does not change the status. `onPaymentRefunded` occurs for both. |

For a skipped event, the response status is `200`. Thus, the payment provider does not send the event again.

An order has one of these statuses: `created`, `paid`, `failed`, or `refunded`. These changes are possible:

- `created` to `paid`
- `created` to `failed`
- `failed` to `paid`
- `paid` to `refunded`

Refer to [docs/06-webhooks.md](docs/06-webhooks.md).

## Source structure

| Location | Content |
|---|---|
| `src/createBillingEngine.ts` | The main entry point. It connects all the parts. |
| `src/domain/` | The business rules. This part does not know the payment provider. |
| `src/providers/PaymentProvider.ts` | The adapter interface. |
| `src/providers/razorpay/` | The Razorpay adapter. Only this directory knows Razorpay. |
| `src/data-access/` | The TypeORM entities, the repository, the SQL schema, and the migration. |
| `src/entry-points/http/` | The Express routers and the error handler. |
| `src/cli/` | The `init` and `sql` commands. |

## Add a payment provider

1. Create a directory in `src/providers/` for the new provider.
2. Write a class that implements the `PaymentProvider` interface.
3. Export the class from an `index.ts` file in the new directory.
4. Add a subpath for the new directory to `exports` in `package.json`.
5. Add an entry for the provider to `src/cli/providerScaffolds.ts`.
6. Write the tests. Use `test/razorpayProvider.test.ts` as an example.
7. Add the new adapter to the `providers` list in your application.

You do not change `BillingService`, the database schema, or the routers.

Refer to [docs/07-add-payment-provider.md](docs/07-add-payment-provider.md) for the full procedure.

## Migrate linkTracker

| Current linkTracker component | Replacement |
|---|---|
| `RazorpayService`, `PaymentController` | billing-engine |
| `paymentApi.ts` | `billing.checkoutRouter` |
| `webhookApi.ts` | `billing.webhookRouter` |
| `UserService.upgradeUser` | The `onPaymentSucceeded` hook |
| `payment_orders`, `payment_events` | `billing_orders`, `billing_events` |
| `PG_KEY_ID`, `PG_KEY_SECRET`, `WEBHOOK_SECRET` | `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET` |
| `POST /api/payment/create-payment-order` with `{ subscriptionType }` | `POST /api/billing/orders` with `{ planId }` |
| Webhook URL `/webhook/payments` | Webhook URL `/webhooks/razorpay` |

Keep the old tables. They contain the payment history.

CAUTION: Change the webhook URL in the Razorpay dashboard only after you deploy the new code. If you change it first, Razorpay sends events to a path that does not exist.

Refer to [docs/08-migrate-linktracker.md](docs/08-migrate-linktracker.md) for the full procedure.

## Development

1. Install the dependencies:

    ```bash
    yarn install
    ```

2. Run the tests:

    ```bash
    yarn test
    ```

3. Do a type check:

    ```bash
    yarn typecheck
    ```

4. Build the package:

    ```bash
    yarn build
    ```

Refer to [docs/10-development.md](docs/10-development.md).

If a problem occurs, refer to [docs/09-troubleshooting.md](docs/09-troubleshooting.md).
