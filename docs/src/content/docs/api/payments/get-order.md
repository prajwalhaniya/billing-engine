---
title: "Get an order"
description: "GET /v1/orders/{orderId}: the status of one payment."
sidebar:
  order: 3
  badge:
    text: GET
    class: method-badge method-get
---
```http
GET /v1/orders/{orderId}
```

Returns the status of one order of this app. Ask for it after the Razorpay widget closes. Do not give access in the browser: give access only after this request returns `paid`.

## Path parameters

| Parameter | Rule |
|---|---|
| `orderId` | The `orderId` from [Start a checkout](../start-checkout/). |

## Example

```bash
curl "https://billing.example.com/v1/orders/ca41bd15-e415-4380-8777-3275cab16565" \
    -H "Authorization: Bearer $BILLING_API_KEY"
```

## Response

Status `200`:

```json
{
    "orderId": "ca41bd15-e415-4380-8777-3275cab16565",
    "status": "paid",
    "planId": "46344643-1d76-4c1f-af72-4bd95bd07cd8",
    "amountMinor": 49900,
    "currency": "INR",
    "paidAt": "2026-12-17T10:30:00.000Z"
}
```

| Field | Type | Meaning |
|---|---|---|
| `orderId` | UUID | The order ID. |
| `status` | string | `created`: not paid yet. `paid`: the payment succeeded. `failed`: the last attempt failed. `refunded`: Razorpay returned the full amount. |
| `planId` | UUID | The plan ID. |
| `amountMinor` | integer | The amount of the order. |
| `currency` | string | The currency of the order. |
| `paidAt` | date or `null` | The time of the payment. |

## Errors

| Status | Code | Cause |
|---|---|---|
| `404` | `not_found` | The order does not exist, or it belongs to a different app. |
