# Troubleshooting

Find the problem in the table. Then do the corrective action.

## Start problems

| Problem | Cause | Corrective action |
|---|---|---|
| The application stops with `Missing Razorpay environment variables`. | One or more variables are not set when the application imports `billing.ts`. | Set the variables in `.env`. Start the application with `node -r dotenv/config`. Refer to [02-installation.md](02-installation.md#procedure-5-set-the-environment-variables). |
| The application stops with `createBillingEngine needs at least one payment provider`. | The `providers` list is empty. | Add an adapter to `providers`. |
| The application stops with `Provider names must be unique`. | Two adapters have the same name. | Remove one of the adapters. |
| A checkout request returns `422 customer_email_required`. | `resolveCustomer` returned no email address, or an email address that is not valid. | Make sure that the function reads the email address of the signed-in user. Make sure that each user has an email address. |
| The application stops with `Plans must be a non-empty map`. | The `plans` object is empty, or a plan is not valid. | Make sure that each `amountMinor` is a positive integer. Make sure that each `currency` has three letters. |
| The first request fails with `No metadata for "BillingOrder" was found`. | The `DataSource` does not contain the billing entities. | Add `...billingEntities` to the `entities` list. |
| The first request fails with `relation "billing_orders" does not exist`. | The database does not contain the billing tables. | Apply the schema. Refer to [02-installation.md](02-installation.md#procedure-3-create-the-database-tables). |

## Checkout problems

| Problem | Cause | Corrective action |
|---|---|---|
| `POST /orders` returns `401`. | `resolveCustomer` returned `undefined`, or a customer with no `id`. | Mount the checkout router after the authentication middleware. Make sure that the function reads the correct property. |
| `POST /orders` returns `400` with `unknown_plan`. | The plan ID is not in `plans`. | Use a plan ID from `GET /plans`. |
| `POST /orders` returns `404` with `unknown_provider`. | The `provider` field has a name that no adapter has. | Remove the `provider` field, or use a configured name. |
| `POST /orders` returns `502`. | Razorpay rejected the request. | Look at the `cause` in the error log. Make sure that the key ID and the key secret are correct. |
| `GET /orders/:orderId` returns `400`. | The order ID is not a UUID. | Use the `orderId` from the `POST /orders` response. Do not use the Razorpay order ID. |
| `GET /orders/:orderId` returns `404`. | A different customer owns the order. | Send the request with the token of the customer who created the order. |

## Webhook problems

| Problem | Cause | Corrective action |
|---|---|---|
| The webhook returns `400` with `invalid_webhook_signature`. | The webhook secret in the host application is different from the secret in the dashboard. | Make the two secrets the same. Restart the application. |
| The webhook returns `400` with `invalid_webhook_signature`, and the secrets are the same. | A proxy or a middleware changed the body before billing-engine read it. | Mount the webhook router before all body parsers. Do not let the proxy change the body. |
| The webhook returns `500` with `raw_body_unavailable`. | A JSON parser read the body before the webhook router. | Mount the webhook router before `express.json()`, or set `req.rawBody`. Refer to [06-webhooks.md](06-webhooks.md#raw-body). |
| The webhook returns `404` with `unknown_provider`. | The URL path does not agree with the adapter name. | Set the URL to `/webhooks/razorpay`. |
| The webhook returns `200` with `skipped`. | billing-engine cannot apply the event. | Read the `reason` field. Refer to [06-webhooks.md](06-webhooks.md#events-that-billing-engine-cannot-apply). |
| The webhook returns `500`, and the log shows a hook error. | The hook threw an error. The transaction rolled back. | Correct the hook. Razorpay sends the event again, and billing-engine applies it. |
| The webhook returns `502` for `payment.authorized`. | `captureAuthorizedPayments` is `true`, and Razorpay captured the payment automatically. | Set `captureAuthorizedPayments` to `false`. |
| The order stays `created` after the payment. | Razorpay did not send the event, or the event was skipped. | Look at the webhook log in the Razorpay dashboard. Look at the `billing_events` table for the order. |

## Database queries for diagnosis

To see all events for one Razorpay order:

```sql
SELECT provider_event_name, event_type, processed_at, failure_reason, created_at
FROM billing_events
WHERE provider_order_id = 'order_Nxxxxxxxx'
ORDER BY created_at;
```

To see events that billing-engine stored but did not process:

```sql
SELECT provider_event_id, provider_event_name, created_at
FROM billing_events
WHERE processed_at IS NULL
ORDER BY created_at;
```

To see the orders of one customer:

```sql
SELECT id, plan_id, amount_minor, status, paid_at, created_at
FROM billing_orders
WHERE customer_id = '<customer-id>'
ORDER BY created_at DESC;
```
