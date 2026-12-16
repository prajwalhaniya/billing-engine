# HTTP API

This document gives the endpoints of the two routers. The paths in this document use these mount points:

- `checkoutRouter` at `/api/billing`
- `webhookRouter` at `/webhooks`

If you use different mount points, change the paths.

## Checkout endpoints

The host application must authenticate each checkout request. billing-engine gets the customer from `resolveCustomer`.

The maximum size of a checkout request body is 10 KB.

### GET /api/billing/plans

Returns all plans.

Response `200`:

```json
{
    "plans": {
        "pro": { "amountMinor": 1499, "currency": "INR", "description": "Pro plan" },
        "premium": { "amountMinor": 9999, "currency": "INR", "description": "Premium plan" }
    }
}
```

### POST /api/billing/orders

Creates an order for one plan.

Request body:

| Field | Type | Necessary | Function |
|---|---|---|---|
| `planId` | `string` | Yes | The ID of the plan. |
| `provider` | `string` | No | The name of the payment provider. If you do not give it, billing-engine uses the default provider. |

```json
{ "planId": "pro" }
```

Response `201`:

```json
{
    "orderId": "ca41bd15-e415-4380-8777-3275cab16565",
    "provider": "razorpay",
    "planId": "pro",
    "amountMinor": 1499,
    "currency": "INR",
    "checkoutParams": {
        "key": "rzp_live_xxxxxxxx",
        "order_id": "order_Nxxxxxxxx",
        "amount": 1499,
        "currency": "INR"
    }
}
```

The content of `checkoutParams` changes with the payment provider. Give `checkoutParams` to the checkout widget of the payment provider.

### GET /api/billing/orders/:orderId

Returns the status of one order. Only the customer who created the order can read it.

Response `200`:

```json
{
    "orderId": "ca41bd15-e415-4380-8777-3275cab16565",
    "provider": "razorpay",
    "planId": "pro",
    "amountMinor": 1499,
    "currency": "INR",
    "status": "paid",
    "accessDurationDays": 30,
    "paidAt": "2026-12-16T10:30:00.000Z",
    "createdAt": "2026-12-16T10:29:12.000Z"
}
```

If a different customer asks for the order, the response status is `404`. This response does not tell the customer that the order exists.

### GET /api/billing/me

Returns the signed-in customer and the subscription of that customer.

Response `200`:

```json
{
    "customer": { "id": "user_42", "email": "asha@example.com", "name": "Asha" },
    "subscription": {
        "status": "active",
        "planId": "pro",
        "orderId": "ca41bd15-e415-4380-8777-3275cab16565",
        "startsAt": "2026-12-16T10:30:00.000Z",
        "expiresAt": "2027-01-15T10:30:00.000Z",
        "isLifetime": false
    }
}
```

| Field | Function |
|---|---|
| `customer` | The value that `resolveCustomer` returned, after validation. The email address is in lowercase. |
| `subscription.status` | `active`: the customer has access now. `expired`: the last access period ended. `none`: the customer has no paid order. |
| `subscription.planId` | The plan of the current access period. If the status is `expired`, the plan of the last period. |
| `subscription.orderId` | The order that started the current access period. |
| `subscription.startsAt` | The start of the current access period. |
| `subscription.expiresAt` | The date when the access ends. This includes all periods that the customer paid in advance. It is `null` for lifetime access and for the status `none`. |
| `subscription.isLifetime` | `true` if the customer has access that does not expire. |

Refer to [03-configuration.md](03-configuration.md#access-periods) for the rules that calculate the access periods.

### GET /api/billing/me/orders

Returns the orders of the signed-in customer. The newest order is first. The response contains a maximum of 50 orders.

Response `200`:

```json
{
    "orders": [
        {
            "orderId": "ca41bd15-e415-4380-8777-3275cab16565",
            "provider": "razorpay",
            "planId": "pro",
            "amountMinor": 1499,
            "currency": "INR",
            "status": "paid",
            "accessDurationDays": 30,
            "paidAt": "2026-12-16T10:30:00.000Z",
            "createdAt": "2026-12-16T10:29:12.000Z"
        }
    ]
}
```

## Webhook endpoint

### POST /webhooks/:provider

The payment provider calls this endpoint. Do not call it from the frontend.

The `:provider` value is the name of an adapter, for example `razorpay`. The maximum size of the body is 1 MB.

Response `200` has one of three statuses:

| Status | Meaning |
|---|---|
| `processed` | billing-engine applied the event. |
| `duplicate` | billing-engine applied this event before. It did not apply it again. |
| `skipped` | billing-engine stored the event but could not apply it. The `reason` field gives the cause. |

```json
{ "status": "processed", "eventType": "payment.succeeded" }
```

Refer to [06-webhooks.md](06-webhooks.md) for the event processing rules.

## Error responses

All errors from billing-engine have this format:

```json
{ "error": { "code": "unknown_plan", "message": "Plan \"gold\" does not exist" } }
```

A validation error also contains an `issues` list. It does not contain a `message`.

| HTTP status | Code | Cause |
|---|---|---|
| 400 | `invalid_request` | The request body or a path parameter is not valid. |
| 400 | `unknown_plan` | The plan ID is not in the configuration. |
| 400 | `invalid_webhook_signature` | The webhook signature is not correct or is not there. |
| 400 | `invalid_webhook_payload` | The webhook body is not valid JSON, or it has an unknown format. |
| 401 | `unauthenticated` | `resolveCustomer` returned no customer, or a customer with no ID. |
| 422 | `customer_email_required` | `resolveCustomer` returned no email address, or an email address that is not valid. |
| 404 | `unknown_provider` | No adapter has this name. |
| 404 | `order_not_found` | The order does not exist, or a different customer owns it. |
| 500 | `raw_body_unavailable` | The webhook router did not get the raw body. |
| 502 | `provider_request_failed` | The payment provider rejected the request or did not respond. |

billing-engine sends all other errors to the error handler of the host application. That error handler sets the response.
