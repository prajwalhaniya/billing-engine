# Configuration

`createBillingEngine` accepts one options object. It returns the engine.

## Options

| Option | Type | Necessary | Default | Function |
|---|---|---|---|---|
| `dataSource` | TypeORM `DataSource` | Yes | None | The database connection. It must contain `billingEntities`. |
| `providers` | `PaymentProvider[]` | Yes | None | The payment providers. The first provider is the default provider. |
| `plans` | `PlanCatalog` | Yes | None | The plans that customers can buy. |
| `resolveCustomerId` | Function | Yes | None | Returns the customer ID for a request. |
| `hooks` | `BillingHooks` | No | No hooks | The functions that billing-engine calls after a status change. |
| `logger` | `BillingLogger` | No | A winston logger that writes JSON to the console | The logger for billing-engine messages. |
| `captureAuthorizedPayments` | `boolean` | No | `false` | Captures each authorized payment. |

## Validation at start

`createBillingEngine` examines the options at start. It stops the application with an `invalid_configuration` error if:

- The `providers` list is empty.
- Two providers have the same name.
- The `plans` object is empty.
- A plan amount is not a positive integer.
- A currency code does not have three letters.

## providers

Each item is an adapter. For Razorpay, use the environment variables:

```ts
import { RazorpayProvider } from "billing-engine/razorpay";

providers: [RazorpayProvider.fromEnv()],
```

To give the values directly, use the constructor:

```ts
providers: [new RazorpayProvider({ keyId, keySecret, webhookSecret })],
```

The name of the adapter sets the webhook path. For example, the `razorpay` adapter gets events at `/webhooks/razorpay`.

## plans

`plans` is an object. Each key is a plan ID. Each value is a plan.

```ts
plans: {
    pro: { amountMinor: 1499, currency: "INR", description: "Pro plan" },
    premium: { amountMinor: 9999, currency: "INR", description: "Premium plan" },
},
```

| Field | Type | Necessary | Function |
|---|---|---|---|
| `amountMinor` | Positive integer | Yes | The price in minor units. 1499 INR minor units are equal to 14.99 rupees. |
| `currency` | Three-letter ISO 4217 code | Yes | The currency of the price. |
| `description` | `string` | No | A text for the frontend. |

The client sends only the plan ID. The client cannot send an amount. This stops a customer who tries to pay a lower price.

## resolveCustomerId

billing-engine calls this function for each checkout request. The function gets the Express request. It returns the customer ID, or `undefined`.

```ts
resolveCustomerId: (request) => request.user?.userId,
```

If the function returns `undefined`, billing-engine sends a `401` response. The function can be `async`.

## hooks

billing-engine calls each hook in a database transaction. The transaction holds a lock on the order row.

| Hook | Time of the call | Parameters |
|---|---|---|
| `onPaymentSucceeded` | The status changes to `paid`. | `{ order, transaction }` |
| `onPaymentFailed` | The status changes from `created` to `failed`. | `{ order, transaction }` |
| `onPaymentRefunded` | The payment provider processes a refund on a `paid` order. | `{ order, transaction, refundedAmountMinor }` |

CAUTION: Use the `transaction` parameter for all database changes in a hook. If you use a different connection, the changes do not roll back after an error.

If a hook throws an error, these things occur:

1. The database transaction rolls back.
2. The order keeps its previous status.
3. The error handler of the host application sends the response. Usually, the status is `500`.
4. The payment provider sends the event again later.

Thus, each hook must give the same result if billing-engine calls it two times.

`onPaymentRefunded` occurs for full refunds and for partial refunds. Only a full refund changes the status to `refunded`.

## logger

The logger must have three methods: `info`, `warn`, and `error`. Each method gets a message and an optional object of fields. A winston logger has these methods. Thus, you can give the logger of the host application:

```ts
import logger from "../services/logger/index.js";

logger,
```

## captureAuthorizedPayments

Razorpay usually captures payments automatically. Keep this option `false` if automatic capture is on in the Razorpay dashboard.

Set this option to `true` only if automatic capture is off. Then billing-engine captures each payment when it gets the `payment.authorized` event.

CAUTION: Do not set this option to `true` when automatic capture is on. Razorpay rejects the second capture, and the webhook returns an error.

## Return value

`createBillingEngine` returns an object with three properties:

| Property | Type | Function |
|---|---|---|
| `checkoutRouter` | Express `Router` | The customer endpoints. Refer to [04-http-api.md](04-http-api.md). |
| `webhookRouter` | Express `Router` | The payment provider endpoint. Refer to [06-webhooks.md](06-webhooks.md). |
| `service` | `BillingService` | The domain service. Use it to call billing-engine from a queue or a script. |
