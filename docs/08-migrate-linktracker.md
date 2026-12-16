# Migrate linkTracker

Use this procedure to replace the Razorpay code in linkTracker with billing-engine.

## Component map

| Current linkTracker component | Replacement |
|---|---|
| `src/services/RazorpayService.ts` | billing-engine |
| `src/controller/PaymentController.ts` | billing-engine |
| `src/routes/paymentApi.ts` | `billing.checkoutRouter` |
| `src/routes/webhookApi.ts` | `billing.webhookRouter` |
| `UserService.upgradeUser` | The `onPaymentSucceeded` hook |
| `payment_orders` table | `billing_orders` table |
| `payment_events` table | `billing_events` table |
| `PG_KEY_ID` | `RAZORPAY_KEY_ID` |
| `PG_KEY_SECRET` | `RAZORPAY_KEY_SECRET` |
| `WEBHOOK_SECRET` | `RAZORPAY_WEBHOOK_SECRET` |
| `POST /api/payment/create-payment-order` | `POST /api/billing/orders` |
| `POST /webhook/payments` | `POST /webhooks/razorpay` |

## Procedure 1: Install billing-engine

1. Open a terminal in the linkTracker directory.
2. Add the package:

    ```bash
    yarn add file:../../../billing-engine
    ```

3. Create the start files:

    ```bash
    npx billing-engine init --out src/billing --data-source ../dal/dataSource.js
    ```

4. Apply the schema:

    ```bash
    psql -d link_tracker -f src/billing/billing-tables.sql
    ```

## Procedure 2: Configure the engine

1. Open `src/billing/billing.ts`.
2. Replace the file content with this code:

    ```ts
    import { createBillingEngine } from "billing-engine";
    import { RazorpayProvider } from "billing-engine/razorpay";
    import { AppDataSource } from "../dal/dataSource.js";
    import { User, UserTier } from "../dal/models/User.js";
    import logger from "../services/logger/index.js";

    const TIER_BY_PLAN: Record<string, UserTier> = {
        pro: UserTier.PRO,
        premium: UserTier.PREMIUM,
    };

    export const billing = createBillingEngine({
        dataSource: AppDataSource,
        providers: [RazorpayProvider.fromEnv()],
        plans: {
            pro: { amountMinor: 1499, currency: "INR" },
            premium: { amountMinor: 9999, currency: "INR" },
        },
        resolveCustomer: (request) => request.user && { id: request.user.userId, email: request.user.email },
        logger,
        captureAuthorizedPayments: true,
        hooks: {
            async onPaymentSucceeded({ order, transaction }) {
                await transaction.update(User, { id: order.customerId }, { tier: TIER_BY_PLAN[order.planId] });
            },
        },
    });
    ```

3. Look at the **Payment Capture** setting in the Razorpay dashboard.
4. If automatic capture is on, set `captureAuthorizedPayments` to `false`.

The amounts in this code are the same as the amounts in `RazorpayService.createOrder`.

## Procedure 3: Register the entities

1. Open `src/dal/dataSource.ts`.
2. Import `billingEntities` from `billing-engine`.
3. Add `...billingEntities` to the `entities` list.
4. Keep `PaymentOrder` and `PaymentEvent` in the list. The old tables contain the payment history.

## Procedure 4: Change the routes

1. Open `src/server.ts`.
2. Import `billing` from `./billing/billing.js`.
3. Replace `app.use("/webhook", webhookRoutes);` with this line:

    ```ts
    app.use("/webhooks", billing.webhookRouter);
    ```

4. Replace `app.use("/api/payment", paymentRoutes);` with this line:

    ```ts
    app.use("/api/billing", billing.checkoutRouter);
    ```

5. Keep the `express.json` call with the `verify` function. It sets `req.rawBody`, and the webhook router uses it.

The checkout router is after `app.use(verifyRequest())`. Thus, `req.user` contains the user.

## Procedure 5: Change the environment variables

1. Open the `.env` file on the server.
2. Add `RAZORPAY_KEY_ID` with the value of `PG_KEY_ID`.
3. Add `RAZORPAY_KEY_SECRET` with the value of `PG_KEY_SECRET`.
4. Add `RAZORPAY_WEBHOOK_SECRET` with the value of `WEBHOOK_SECRET`.
5. Make sure that the start command loads the `.env` file first. The `serve` script uses `node -r dotenv/config`, so it is correct.

## Procedure 6: Change the frontend

1. Change the order request path from `/api/payment/create-payment-order` to `/api/billing/orders`.
2. Change the request body from `{ subscriptionType: "pro" }` to `{ planId: "pro" }`.
3. Give `response.checkoutParams` to the Razorpay widget.
4. Read the order status after the payment. Refer to [05-frontend-checkout.md](05-frontend-checkout.md).

The old response had the format `{ success, message }`. The new response is the checkout session. Errors use HTTP status codes.

## Procedure 7: Change the Razorpay webhook

CAUTION: Do this procedure only after you deploy the new code. If you change the URL first, Razorpay sends events to a path that does not exist.

1. Deploy the new code.
2. Sign in to the Razorpay dashboard.
3. Change the webhook URL from `/webhook/payments` to `/webhooks/razorpay`.
4. Add the `payment.captured`, `payment.failed`, and `refund.processed` events.
5. Make a payment in test mode.
6. Make sure that the tier of the test user changes.
7. Make sure that `billing_events` contains the events with a processed time.

## Procedure 8: Remove the old code

Do this procedure after the new code operates correctly in production for some days.

1. Remove `src/services/RazorpayService.ts`.
2. Remove `src/controller/PaymentController.ts`.
3. Remove `src/routes/paymentApi.ts`.
4. Remove `src/routes/webhookApi.ts`.
5. Remove `upgradeUser` from `src/services/UserService.ts`.
6. Remove `PG_KEY_ID`, `PG_KEY_SECRET`, and `WEBHOOK_SECRET` from `.env`.

Keep the `payment_orders` and `payment_events` tables. They contain the payment history.

## Problems that the migration corrects

The old code had two security problems:

- `handleWebhookEvent` did not wait for `verifyRequestSignature`. A promise is always true, so the code accepted all webhook requests.
- The signature comparison was not timing-safe.

billing-engine corrects these problems. Refer to [06-webhooks.md](06-webhooks.md).
