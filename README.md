# billing-engine

One-time payments for Express 5 + TypeORM (Postgres) apps. Checkout, signed webhooks, idempotency and order state are handled here. Your app only decides what a successful payment *grants*.

Payment partners plug in through a single adapter interface. Razorpay ships today.

Full documentation, written in ASD-STE100 Simplified Technical English, is in [`docs/`](docs/README.md).

## Integrate in four steps

```bash
yarn add billing-engine                 # or: yarn add file:../billing-engine
npx billing-engine init                 # writes src/billing/billing.ts, the SQL, and .env.example keys
psql "$DATABASE_URL" -f src/billing/billing-tables.sql
```

Then wire it into your server:

```ts
import { billingEntities } from "billing-engine";
import { billing } from "./billing/billing.js";

// dataSource.ts
entities: [User, /* ... */ ...billingEntities],

// server.ts — the webhook router must see the raw body to verify signatures,
// so mount it before express.json() (or keep the raw body on req.rawBody).
app.use("/webhooks", billing.webhookRouter);
app.use(express.json());
app.use("/api/billing", verifyRequest(), billing.checkoutRouter);
```

Set `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`. In the Razorpay dashboard, point the webhook at `https://<your-host>/webhooks/razorpay` and subscribe to `payment.authorized`, `payment.captured`, `payment.failed`, `order.paid` and `refund.processed`.

`RazorpayProvider.fromEnv()` reads the environment when `billing.ts` is imported. Load env first, for example with `node -r dotenv/config`. Calling `dotenv.config()` inside `server.ts` is too late, because ESM imports are hoisted.

CLI options: `init --provider razorpay --out src/billing --data-source ../dal/dataSource.js --force`. Run `npx billing-engine sql` to print the schema.

If you use TypeORM migrations instead of raw SQL, add `...billingMigrations` to your DataSource `migrations`.

## Configuration

```ts
export const billing = createBillingEngine({
    dataSource: AppDataSource,
    providers: [RazorpayProvider.fromEnv()],          // first one is the default
    plans: {
        pro: { amountMinor: 1499, currency: "INR" },     // amounts in paise / cents
        premium: { amountMinor: 9999, currency: "INR" },
    },
    resolveCustomerId: (request) => request.user?.userId,
    hooks: {
        async onPaymentSucceeded({ order, transaction }) {
            await transaction.update(User, { id: order.customerId }, { tier: TIER_BY_PLAN[order.planId] });
        },
        async onPaymentFailed({ order, transaction }) {},
        async onPaymentRefunded({ order, transaction, refundedAmountMinor }) {},
    },
    logger,                          // optional: any winston-compatible logger
    captureAuthorizedPayments: false // set true only if Razorpay auto-capture is off
});
```

Hooks receive the TypeORM `transaction` that holds a row lock on the order. Anything you write through it commits atomically with the order's status change. If the hook throws, both roll back and the webhook returns 500, so the provider retries.

## HTTP API

| Method | Path | Body / result |
|---|---|---|
| `GET` | `/api/billing/plans` | `{ plans }` |
| `POST` | `/api/billing/orders` | `{ planId, provider? }` → `201 { orderId, amountMinor, currency, checkoutParams }` |
| `GET` | `/api/billing/orders/:orderId` | `{ orderId, status, planId, amountMinor, paidAt, ... }` (only the owner) |
| `POST` | `/webhooks/:provider` | called by the provider |

The client never sends an amount. Amounts always come from `plans`. Errors use proper status codes with `{ error: { code, message } }`.

For Razorpay, `checkoutParams` is `{ key, order_id, amount, currency }`, ready to spread into the checkout widget:

```js
const checkout = await api.post("/api/billing/orders", { planId: "pro" });
new Razorpay({ ...checkout.checkoutParams, handler: () => pollOrder(checkout.orderId) }).open();
```

The webhook is the source of truth. After checkout, poll `GET /orders/:orderId` until `status` is `paid`.

## How it behaves

- **Signatures**: verified with HMAC-SHA256 over the raw body using a timing-safe compare.
- **Idempotency**: every event is stored in `billing_events`, unique on `(provider, provider_event_id)`. A redelivered, already-processed event returns `duplicate`. `order.paid` and `payment.captured` both mean "succeeded", and the order row lock plus status check guarantees the hook runs once.
- **Amount check**: a payment whose amount or currency differs from the order is *not* applied. The event is kept with a `failure_reason` and the webhook returns 200, so it isn't retried forever.
- **Unknown orders** (payments not created through this engine) are recorded and skipped the same way.
- **Failed → retried → paid** on the same order is supported.
- **Refunds**: a full refund sets `refunded`. Partial refunds leave the order `paid`. `onPaymentRefunded` runs in both cases with the refunded amount.

Order statuses: `created → paid → refunded`, with `created → failed → paid` allowed.

## Layout

```
src/
├─ createBillingEngine.ts        public entry: wires everything together
├─ domain/                       provider-agnostic business logic
│  ├─ BillingService.ts          checkout + webhook state machine
│  ├─ BillingRepository.ts       persistence port
│  ├─ errors.ts                  BillingError + HTTP status mapping
│  └─ types.ts
├─ providers/
│  ├─ PaymentProvider.ts         ← the adapter interface
│  └─ razorpay/                  the only code that knows Razorpay exists
├─ data-access/                  TypeORM entities, repository, schema SQL + migration
├─ entry-points/http/            thin Express routers + error mapping
└─ cli/                          `billing-engine init | sql`
```

## Adding a payment partner

1. Create `src/providers/<partner>/` with a class implementing `PaymentProvider`:

    ```ts
    export class StripeProvider implements PaymentProvider {
        readonly name = "stripe";                 // becomes /webhooks/stripe

        static fromEnv(): StripeProvider { /* validate env with zod, like razorpayConfig.ts */ }

        async createOrder(request: ProviderOrderRequest): Promise<ProviderOrder> {
            // create the partner's order/intent for request.amountMinor + currency
            // return its id and whatever the frontend SDK needs as checkoutParams
        }

        verifyAndParseWebhook({ rawBody, headers }: WebhookRequest): ProviderWebhookEvent {
            // throw BillingError("invalid_webhook_signature") if the signature fails,
            // then map the partner's event name onto a BillingEventType
        }

        async capturePayment(request: CapturePaymentRequest): Promise<void> {}
    }
    ```

2. Export it from `src/providers/<partner>/index.ts` and add a subpath in `package.json` `exports`.
3. Add an entry to `src/cli/providerScaffolds.ts` so `init --provider <partner>` works.
4. Pass it in `providers: [RazorpayProvider.fromEnv(), StripeProvider.fromEnv()]`. Clients choose it with `{ planId, provider: "stripe" }`.

`BillingService`, the database schema and the routers don't change. Use `test/razorpayProvider.test.ts` as the template for the adapter's tests.

## Migrating linkTracker

| linkTracker today | With billing-engine |
|---|---|
| `RazorpayService`, `PaymentController`, `paymentApi.ts`, `webhookApi.ts` | `billing.checkoutRouter` / `billing.webhookRouter` |
| `payment_orders`, `payment_events` | `billing_orders`, `billing_events` (old tables can stay for history) |
| `UserService.upgradeUser` | `onPaymentSucceeded` hook: `transaction.update(User, { id: order.customerId }, { tier })` |
| `PG_KEY_ID`, `PG_KEY_SECRET`, `WEBHOOK_SECRET` | `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET` |
| `POST /api/payment/create-payment-order` `{ subscriptionType }` | `POST /api/billing/orders` `{ planId }` |
| webhook URL `/webhook/payments` | `/webhooks/razorpay`; update it in the Razorpay dashboard |

## Development

```bash
yarn install
yarn test        # node:test via tsx
yarn typecheck
yarn build
```
