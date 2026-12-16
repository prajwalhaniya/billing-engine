# Webhooks

A payment provider sends a webhook event when the status of a payment changes. billing-engine uses these events to change the status of orders.

## Procedure: Configure the Razorpay webhook

1. Sign in to the Razorpay dashboard.
2. Go to **Account & Settings > Webhooks**.
3. Click **Add New Webhook**.
4. Set the webhook URL to `https://<your-host>/webhooks/razorpay`.
5. Type a secret value in the **Secret** field.
6. Select these events:
    - `payment.authorized`
    - `payment.captured`
    - `payment.failed`
    - `order.paid`
    - `refund.processed`
7. Click **Create Webhook**.
8. Set `RAZORPAY_WEBHOOK_SECRET` in the host application to the secret from step 5.
9. Restart the host application.

CAUTION: Use HTTPS for the webhook URL. With HTTP, other persons can read the payment data.

## Event processing

billing-engine does these steps for each webhook request:

1. It finds the adapter from the `:provider` path value.
2. It verifies the signature with the raw body.
3. It converts the provider event to a billing event type.
4. It stores the event in the `billing_events` table.
5. If the event has a processed time, it returns `duplicate` and stops.
6. It applies the event to the order.
7. It records the processed time on the event.

If the signature is not correct, billing-engine does not store the event. The response status is `400`.

## Event types

The adapter converts each provider event to one billing event type.

| Razorpay event | Billing event type | Action |
|---|---|---|
| `order.paid` | `payment.succeeded` | Changes the order to `paid`. Calls `onPaymentSucceeded`. |
| `payment.captured` | `payment.succeeded` | Changes the order to `paid`. Calls `onPaymentSucceeded`. |
| `payment.failed` | `payment.failed` | Changes a `created` order to `failed`. Calls `onPaymentFailed`. |
| `refund.processed` | `payment.refunded` | Calls `onPaymentRefunded`. A full refund changes the order to `refunded`. |
| `payment.authorized` | `payment.authorized` | Captures the payment if `captureAuthorizedPayments` is `true`. |
| All other events | `ignored` | Stores the event only. |

Razorpay sends `order.paid` and `payment.captured` for one payment. billing-engine calls `onPaymentSucceeded` only one time. The order row lock and the status check prevent a second call.

## Duplicate events

A payment provider can send the same event more than one time. billing-engine uses the event ID to find duplicates.

- For Razorpay, the event ID comes from the `x-razorpay-event-id` header.
- If the header is not there, the event ID is the SHA-256 hash of the body.

The `billing_events` table has a unique index on the provider name and the event ID. Thus, the table contains each event only one time.

## Events that billing-engine cannot apply

billing-engine skips an event in these conditions:

| Condition | Result |
|---|---|
| No order has the provider order ID of the event. | The event is skipped. |
| The paid amount or currency is different from the order. | The event is skipped. The order stays unpaid. |
| The event does not have a payment ID, an amount, or a currency. | The event is skipped. |

For a skipped event, billing-engine does these things:

1. It writes the cause to the `failure_reason` column.
2. It records the processed time.
3. It writes an error message to the logger.
4. It sends a `200` response.

The `200` response tells the payment provider to stop. A provider does not send an event again after a `200` response. A second attempt cannot give a different result.

CAUTION: Examine skipped events each day. An amount difference can show an attempt to pay a lower price.

```sql
SELECT provider_event_id, provider_event_name, failure_reason, created_at
FROM billing_events
WHERE failure_reason IS NOT NULL
ORDER BY created_at DESC;
```

## Errors that cause a retry

If an unexpected error occurs, the error handler of the host application sends the response. Usually, the status is `500`. For example, the database is not available, or a hook throws an error. The event stays in the table without a processed time.

The payment provider sends the event again later. billing-engine then applies the event.

## Raw body

billing-engine calculates the signature from the exact bytes of the body. Thus, the webhook router must get the raw body.

The webhook router accepts the raw body from one of two sources:

1. Its own raw body parser. This parser operates only if no other parser read the body first.
2. The `req.rawBody` property. Your JSON parser can set this property.

If neither source has the body, the response status is `500` with the code `raw_body_unavailable`. Refer to [02-installation.md](02-installation.md#procedure-7-mount-the-routers).
