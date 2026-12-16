---
title: "Library mode"
description: "billing-engine can also operate inside one Express 5 application, without the separate service. This mode has no dashboard, no apps, and no pricing pages."
---
billing-engine can also operate inside one Express 5 application, without the separate service. This mode has no dashboard, no apps, and no pricing pages.

Use library mode only if all of these conditions are true:

- You have one application.
- The application uses Express 5, TypeORM, and PostgreSQL.
- You do not need the dashboard.

For all other conditions, use the service. Refer to [Installation](../installation/).

## Differences

| Item | Service | Library mode |
|---|---|---|
| Plans | In the database. You edit them in the dashboard. | In code, in the `plans` option. |
| Access | Your application asks the `/v1` API. | Your hook functions change your own tables. |
| Customer | Identified by email address and external ID. | Given by your `resolveCustomer` function. |
| Invoices and callbacks | Yes | No |

## Procedure: Install in an application

1. Add the package to the application:

    ```bash
    yarn add billing-engine
    ```

2. Create the start files:

    ```bash
    npx billing-engine init
    ```

    This command creates `src/billing/billing.ts` and `src/billing/billing-tables.sql`.

3. Create the tables:

    ```bash
    psql "$DATABASE_URL" -f src/billing/billing-tables.sql
    ```

4. Add `...billingEntities` to the `entities` of your TypeORM `DataSource`.
5. Mount the webhook router before `express.json()`:

    ```ts
    app.use("/webhooks", billing.webhookRouter);
    app.use(express.json());
    ```

6. Mount the checkout router after your authentication middleware:

    ```ts
    app.use("/api/billing", requireUser, billing.checkoutRouter);
    ```

7. Set `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, and `RAZORPAY_WEBHOOK_SECRET`.
8. Write the plans and the `onPaymentSucceeded` hook in `src/billing/billing.ts`.

:::caution
Mount the webhook router before `express.json()`. If `express.json()` reads the body first, billing-engine cannot verify the signature.
:::

## Configuration

```ts
export const billing = createBillingEngine({
    dataSource: AppDataSource,
    providers: [RazorpayProvider.fromEnv()],
    plans: {
        pro: { amountMinor: 49900, currency: "INR", durationDays: 30 },
    },
    resolveCustomer: (request) => request.user && { id: request.user.id, email: request.user.email },
    hooks: {
        async onPaymentSucceeded({ order, transaction }) {
            await transaction.update(User, { id: order.customerId }, { tier: "pro" });
        },
    },
});
```

Each hook gets a TypeORM `transaction`. Use it for all database changes in the hook. If the hook throws an error, the change of the order rolls back too.

## Endpoints

| Method | Path | Function |
|---|---|---|
| `GET` | `/api/billing/plans` | Lists the plans. |
| `GET` | `/api/billing/me` | Returns the signed-in customer and the subscription. |
| `GET` | `/api/billing/me/orders` | Returns the last 50 orders of the customer. |
| `POST` | `/api/billing/orders` | Starts a checkout. Body: `{ planId }`. |
| `GET` | `/api/billing/orders/<orderId>` | Returns the status of one order of the customer. |
| `POST` | `/webhooks/razorpay` | Razorpay sends payment events here. |

The source of library mode is in `src/createBillingEngine.ts`, `src/entry-points/http/`, and `src/cli/`.
