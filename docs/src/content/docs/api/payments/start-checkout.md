---
title: "Start a checkout"
description: "POST /v1/checkout: start a payment for one plan, and get the values for the Razorpay widget."
sidebar:
  order: 2
  badge:
    text: POST
    class: method-badge method-post
---
```http
POST /v1/checkout
```

Starts a payment for one plan. The response contains the values for the Razorpay checkout widget in your frontend.

The price always comes from the plan. A client cannot set the amount.

## Body

| Field | Type | Necessary | Rule |
|---|---|---|---|
| `planId` | UUID | Yes | A plan of this app that is for sale. |
| `subscriber.email` | string | Yes | A valid email address. Maximum 254 characters. |
| `subscriber.name` | string | No | 1 to 200 characters. |
| `subscriber.phone` | string | No | 7 to 20 characters: digits, spaces, dashes, and an optional `+` at the start. |
| `subscriber.externalId` | string | No | The user ID in your application. 1 to 200 characters. Send it, so that the payment goes to the correct subscriber. |

The service ignores all other fields.

## Example

```bash
curl -X POST "https://billing.example.com/v1/checkout" \
    -H "Authorization: Bearer $BILLING_API_KEY" \
    -H "Content-Type: application/json" \
    -d '{ "planId": "46344643-1d76-4c1f-af72-4bd95bd07cd8", "subscriber": { "email": "asha@example.com", "name": "Asha Rao", "externalId": "user_42" } }'
```

## Response

Status `201`:

```json
{
    "orderId": "ca41bd15-e415-4380-8777-3275cab16565",
    "provider": "razorpay",
    "planId": "46344643-1d76-4c1f-af72-4bd95bd07cd8",
    "amountMinor": 49900,
    "currency": "INR",
    "checkoutParams": {
        "key": "rzp_live_xxxxxxxx",
        "order_id": "order_Nxxxxxxxx",
        "amount": 49900,
        "currency": "INR",
        "prefill": { "email": "asha@example.com", "name": "Asha Rao" }
    },
    "statusUrl": "https://billing.example.com/v1/orders/ca41bd15-e415-4380-8777-3275cab16565"
}
```

| Field | Type | Meaning |
|---|---|---|
| `orderId` | UUID | The order ID in the service. |
| `provider` | string | `razorpay`. |
| `planId` | UUID | The plan ID. |
| `amountMinor` | integer | The price of the plan. |
| `currency` | string | The currency of the plan. |
| `checkoutParams` | object | Give these values to the Razorpay widget. |
| `statusUrl` | URL | The address of [Get an order](../get-order/) for this order. |

## Subscriber rules

- With `subscriber.externalId`, the service finds the subscriber in the same way as [Register a subscriber](../../subscribers/register-subscriber/).
- Without `subscriber.externalId`, the service finds the subscriber by the email address. If the email address is new for this app, the service creates a subscriber.

## Errors

| Status | Code | Cause |
|---|---|---|
| `400` | `invalid_request` | A field is not valid. |
| `404` | `not_found` | The plan does not exist in this app, is not for sale, or is archived. |
| `409` | `conflict` | The email address belongs to a subscriber with a different `externalId`. |
| `502` | `provider_request_failed` | Razorpay rejected the request or did not respond. |
