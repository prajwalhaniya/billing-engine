---
title: "Add a payment provider"
description: "The service connects to payment providers through one adapter interface. Razorpay is the only adapter now. Use this procedure to add a different provider, for example Cashfree or Stripe."
---
The service connects to payment providers through one adapter interface. Razorpay is the only adapter now. Use this procedure to add a different provider, for example Cashfree or Stripe.

You change the adapter and the start code. You do not change the payment rules, the database schema, or the API.

## Limits of the current version

- The service uses the first provider in the list for all checkouts. A checkout cannot select a different provider now.
- The hosted pricing page opens the Razorpay widget. A different provider needs a change to `src/core/pages/pricingPage.ts`.

## The adapter interface

Each adapter implements the `PaymentProvider` interface in `src/providers/PaymentProvider.ts`:

| Member | Function |
|---|---|
| `name` | A unique, lowercase name. It is also the webhook path: `/webhooks/<name>`. |
| `createOrder(request)` | Creates an order with the provider. Returns the provider order ID and the parameters for the frontend widget. |
| `verifyAndParseWebhook(request)` | Verifies the signature. Converts the provider event to a `ProviderWebhookEvent`. |
| `capturePayment(request)` | Captures an authorized payment. |

Use `src/providers/razorpay/` as the example for all procedures.

## Procedure 1: Write the configuration

1. Create the directory `src/providers/<name>/`.
2. Create a configuration file in this directory.
3. Read the environment variables of the provider with a `zod` schema.
4. If a variable is not set, throw a `BillingError` with the code `invalid_configuration`. Give the names of the variables in the message.

## Procedure 2: Write the adapter

1. Create a class that implements `PaymentProvider`.
2. In `createOrder`, use `request.receipt` as the reference in the provider. It is the order ID of the service.
3. In `createOrder`, use `request.amountMinor` and `request.currency`. Do not calculate a different amount.
4. Put each provider API call in a `try` block.
5. If an API call fails, throw a `BillingError` with the code `provider_request_failed`. Give the original error as `cause`.

## Procedure 3: Write the webhook conversion

:::caution
Verify the signature before you parse the body. If you parse first, the adapter can process a false event.
:::

1. Calculate the signature from `request.rawBody`. Do not calculate it from a parsed object.
2. Compare the signatures with `crypto.timingSafeEqual`.
3. If the signature is not correct, throw a `BillingError` with the code `invalid_webhook_signature`.
4. Parse the body with a `zod` schema.
5. If the body does not agree with the schema, throw a `BillingError` with the code `invalid_webhook_payload`.
6. Convert each provider event name to one billing event type:

    | Billing event type | Use for |
    |---|---|
    | `payment.succeeded` | The provider got the full payment. |
    | `payment.failed` | A payment attempt failed. |
    | `payment.refunded` | The provider returned money to the subscriber. |
    | `payment.authorized` | The bank authorized the payment, but the provider did not capture it. |
    | `ignored` | All other events. |

7. Fill all fields of `ProviderWebhookEvent`:

    | Field | Content |
    |---|---|
    | `providerEventId` | A unique ID of this event from the provider. |
    | `providerEventName` | The original event name. |
    | `type` | The billing event type from step 6. |
    | `providerOrderId` | The provider order ID. It must be equal to the value that `createOrder` returned. |
    | `providerPaymentId` | The provider payment ID. |
    | `amountMinor` | For a refund, the refund amount. For all other events, the payment amount. |
    | `currency` | The currency code. |
    | `payload` | The full parsed body. |

## Procedure 4: Register the adapter

1. Export the class from `src/providers/<name>/index.ts`.
2. Open `src/core/config.ts`.
3. Read the configuration of the new provider in `loadServerConfig`.
4. Open `src/core/main.ts`.
5. Add the adapter to the `providers` list. The first adapter in the list gets all checkouts.
6. Add the new variables to `.env.example`.

## Procedure 5: Write the tests

1. Create a test file in `test/`.
2. Use `test/razorpayProvider.test.ts` as the example.
3. Give a stub client to the adapter. Do not send requests to the real provider.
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

## Procedure 6: Connect the provider

1. In the dashboard of the provider, set the webhook URL to `<PUBLIC_URL>/webhooks/<name>`.
2. Set the variables of the provider in `.env`.
3. Restart the service.
4. Make a test payment.
