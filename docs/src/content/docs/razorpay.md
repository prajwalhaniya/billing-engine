---
title: "Razorpay"
description: "The service uses Razorpay to take payments. One Razorpay account serves all of your apps."
---
The service uses Razorpay to take payments. One Razorpay account serves all of your apps.

## Procedure 1: Get the API keys

1. Sign in to the Razorpay dashboard.
2. Select **Test Mode** or **Live Mode**.
3. Go to **Account & Settings > API Keys**.
4. Generate a key.
5. Write the key ID in `RAZORPAY_KEY_ID` in `.env`.
6. Write the key secret in `RAZORPAY_KEY_SECRET` in `.env`.

Use test keys first. Test keys start with `rzp_test_`. Live keys start with `rzp_live_`.

## Procedure 2: Add the webhook

1. In the Razorpay dashboard, go to **Account & Settings > Webhooks**.
2. Click **Add New Webhook**.
3. Set the webhook URL to `<PUBLIC_URL>/webhooks/razorpay`.
4. Type a secret value in the **Secret** field.
5. Select these events:
    - `payment.authorized`
    - `payment.captured`
    - `payment.failed`
    - `order.paid`
    - `refund.processed`
6. Click **Create Webhook**.
7. Write the secret from step 4 in `RAZORPAY_WEBHOOK_SECRET` in `.env`.
8. Restart the service.

The dashboard shows the webhook URL in the **Integrate** tab of each app.

:::caution
Use HTTPS for the webhook URL in live mode. With HTTP, other persons can read the payment data.
:::

Razorpay must reach the service. For a test on your computer, use a tunnel service that gives your computer a public HTTPS URL.

## Event processing

The service does these steps for each webhook request:

1. It verifies the signature with the raw body and `RAZORPAY_WEBHOOK_SECRET`.
2. It converts the Razorpay event to a billing event type.
3. It stores the event in the `billing_events` table.
4. If it processed this event before, it sends `duplicate` and stops.
5. It applies the event to the order.
6. It records the processed time of the event.

If the signature is not correct, the service does not store the event. The response status is `400`.

## Event types

| Razorpay event | Action of the service |
|---|---|
| `order.paid` | Changes the order to `paid`. Gives the subscription. Adds the invoice job and the `subscription.activated` callback. |
| `payment.captured` | The same as `order.paid`. The service applies only the first of the two events. |
| `payment.failed` | Changes a `created` order to `failed`. Adds the `payment.failed` callback. |
| `refund.processed` | A full refund changes the order to `refunded` and cancels the subscription. Adds the `payment.refunded` callback. |
| `payment.authorized` | Captures the payment if `RAZORPAY_CAPTURE_AUTHORIZED` is `true`. |
| All other events | Stores the event only. |

## Duplicate events

Razorpay can send the same event more than one time. The service uses the `x-razorpay-event-id` header to find duplicates. The `billing_events` table has a unique index on the provider and the event ID. Thus, the service applies each event only one time.

Razorpay sends `order.paid` and `payment.captured` for one payment. The service locks the order row and examines the order status. Thus, it gives the subscription only one time.

## Events that the service cannot apply

The service skips an event in these conditions:

| Condition | Result |
|---|---|
| No order has the Razorpay order ID of the event. | The event is skipped. |
| The paid amount or currency is different from the order. | The event is skipped. The subscriber gets no access. |
| The event does not have a payment ID, an amount, or a currency. | The event is skipped. |

For a skipped event, the service writes the cause in the `failure_reason` column. It sends status `200`, so Razorpay does not send the event again.

:::caution
Examine the skipped events each week. An amount difference can show an attempt to pay a lower price. Refer to [Operations](../operations/#find-skipped-payment-events).
:::

## Errors that cause a retry

If an unexpected error occurs, the service sends status `500`. For example, the database is not available. The event stays without a processed time. Razorpay sends the event again later, and the service applies it then.

## Procedure 3: Change from test mode to live mode

1. Get the live API keys. Refer to Procedure 1.
2. Add a webhook in live mode. Refer to Procedure 2.
3. Write the live values in `.env`.
4. Restart the service.
5. Make a small live payment.
6. Make sure that the payment shows in the **Payments** page of the dashboard.

Orders that you made in test mode stay in the database. Live payments cannot complete them.
