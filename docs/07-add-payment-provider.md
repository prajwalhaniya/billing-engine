# Add a payment provider

Use this procedure to add a new payment provider to billing-engine. You change only the adapter files. You do not change the domain, the database schema, or the routers.

This procedure uses a provider with the name `stripe` as an example.

## The adapter interface

Each adapter implements the `PaymentProvider` interface in `src/providers/PaymentProvider.ts`:

| Member | Function |
|---|---|
| `name` | A unique, lowercase name. It is also the webhook path. |
| `createOrder(request)` | Creates an order with the payment provider. Returns the provider order ID and the checkout parameters. |
| `verifyAndParseWebhook(request)` | Verifies the signature. Converts the event to a `ProviderWebhookEvent`. |
| `capturePayment(request)` | Captures an authorized payment. |

## Procedure 1: Create the adapter directory

1. Create the directory `src/providers/stripe/`.
2. Create the file `src/providers/stripe/stripeConfig.ts`.
3. In this file, read the environment variables with a `zod` schema.
4. Throw a `BillingError` with the code `invalid_configuration` if a variable is not set.

Use `src/providers/razorpay/razorpayConfig.ts` as an example.

## Procedure 2: Write the adapter class

1. Create the file `src/providers/stripe/StripeProvider.ts`.
2. Write a class that implements `PaymentProvider`:

    ```ts
    export class StripeProvider implements PaymentProvider {
        readonly name = "stripe";

        static fromEnv(): StripeProvider {
            return new StripeProvider(readStripeConfigFromEnv());
        }

        async createOrder(request: ProviderOrderRequest): Promise<ProviderOrder> {
            // Create the provider order for request.amountMinor and request.currency.
            // Return the provider order ID and the parameters for the frontend widget.
        }

        verifyAndParseWebhook(request: WebhookRequest): ProviderWebhookEvent {
            // Verify the signature first. Then convert the event.
        }

        async capturePayment(request: CapturePaymentRequest): Promise<void> {}
    }
    ```

3. In `createOrder`, use `request.receipt` as the reference in the provider. It is the billing-engine order ID.
4. In `createOrder`, put each provider API call in a `try` block.
5. If the API call fails, throw a `BillingError` with the code `provider_request_failed`. Give the original error as `cause`.

## Procedure 3: Write the webhook conversion

CAUTION: Verify the signature before you parse the body. If you parse first, the adapter can process an event from an attacker.

1. Calculate the signature from `request.rawBody`. Do not calculate it from a parsed object.
2. Compare the signatures with `crypto.timingSafeEqual`.
3. If the signature is not correct, throw a `BillingError` with the code `invalid_webhook_signature`.
4. Parse the body with a `zod` schema.
5. If the body does not agree with the schema, throw a `BillingError` with the code `invalid_webhook_payload`.
6. Convert each provider event name to one billing event type:

    | Billing event type | Use for |
    |---|---|
    | `payment.succeeded` | The payment provider got the full payment. |
    | `payment.failed` | A payment attempt failed. |
    | `payment.refunded` | The payment provider returned money to the customer. |
    | `payment.authorized` | The bank authorized the payment, but the provider did not capture it. |
    | `ignored` | All other events. |

7. Fill all fields of `ProviderWebhookEvent`:

    | Field | Content |
    |---|---|
    | `providerEventId` | A unique ID for this event from the provider. |
    | `providerEventName` | The original event name. |
    | `type` | The billing event type from step 6. |
    | `providerOrderId` | The provider order ID. It must be equal to the value that `createOrder` returned. |
    | `providerPaymentId` | The provider payment ID. |
    | `amountMinor` | For a refund, the refund amount. For all other events, the payment amount. |
    | `currency` | The currency code. |
    | `payload` | The full parsed body. |

Use `src/providers/razorpay/razorpayWebhook.ts` as an example.

## Procedure 4: Export the adapter

1. Create the file `src/providers/stripe/index.ts`.
2. Export the class and the configuration type from this file.
3. Open `package.json`.
4. Add a subpath to `exports`:

    ```json
    "./stripe": {
        "types": "./dist/providers/stripe/index.d.ts",
        "import": "./dist/providers/stripe/index.js"
    }
    ```

## Procedure 5: Add the adapter to the init command

1. Open `src/cli/providerScaffolds.ts`.
2. Add an entry for the new provider:

    ```ts
    stripe: {
        envKeys: STRIPE_ENV_KEYS,
        importStatement: `import { StripeProvider } from "billing-engine/stripe";`,
        providerExpression: "StripeProvider.fromEnv()",
    },
    ```

3. Make sure that `npx billing-engine init --provider stripe` creates the correct `billing.ts`.

## Procedure 6: Write the tests

1. Create the file `test/stripeProvider.test.ts`.
2. Use `test/razorpayProvider.test.ts` as an example.
3. Give a stub client to the constructor. Do not send requests to the real provider.
4. Write a test for each of these conditions:
    - The provider accepts the order.
    - The provider rejects the order.
    - A correctly signed event converts to the correct billing event type.
    - A changed body causes `invalid_webhook_signature`.
    - An event without a signature causes `invalid_webhook_signature`.
    - An unknown event converts to `ignored`.
5. Run the tests:

    ```bash
    yarn test
    ```

## Procedure 7: Use the new provider

1. Add the adapter to the `providers` list in the host application:

    ```ts
    providers: [RazorpayProvider.fromEnv(), StripeProvider.fromEnv()],
    ```

2. Configure the webhook URL in the provider dashboard: `https://<your-host>/webhooks/stripe`.
3. To use the new provider for an order, send its name:

    ```json
    { "planId": "pro", "provider": "stripe" }
    ```

The first provider in the list stays the default provider.
