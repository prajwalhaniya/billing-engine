---
title: "Callback events"
description: "The signed events that the service sends to the callback URL of an app."
sidebar:
  order: 20
---
The service sends an event to the callback URL of the app when a payment or a subscription changes. Set the callback URL in the **Settings** tab of the app. To verify an event, refer to [Integrate your application](../../integrate-your-application/#procedure-d1-verify-the-signature).

## Event types

| Type | Time |
|---|---|
| `subscription.activated` | A payment succeeded. The user has access now. |
| `subscription.granted` | An admin or your application gave access without a payment. |
| `subscription.cancelled` | A full refund, an admin, or your application stopped the access. |
| `payment.failed` | A payment attempt failed. |
| `payment.refunded` | Razorpay processed a refund. |

## Request

The service sends an HTTP `POST` with these headers:

| Header | Value |
|---|---|
| `content-type` | `application/json` |
| `x-billing-signature` | `t=<unix seconds>,v1=<HMAC-SHA256 hex>` |

The signature is HMAC-SHA256 of `<t>.<raw body>`. The key is the callback signing secret of the app.

## Body

```json
{
    "id": "evt_6f1c2a4e-9a7b-4c1e-8f3d-2b5a7c9e1d4f",
    "type": "subscription.activated",
    "createdAt": "2026-12-17T10:30:02.000Z",
    "data": {
        "orderId": "ca41bd15-e415-4380-8777-3275cab16565",
        "planId": "46344643-1d76-4c1f-af72-4bd95bd07cd8",
        "amountMinor": 49900,
        "currency": "INR",
        "providerPaymentId": "pay_Nxxxxxxxx",
        "subscriber": { "id": "…", "email": "asha@example.com", "name": "Asha Rao", "externalId": "user_42" },
        "plan": { "id": "46344643-1d76-4c1f-af72-4bd95bd07cd8", "name": "Pro", "billingInterval": "monthly", "features": ["Unlimited links"] },
        "subscription": {
            "status": "active",
            "source": "payment",
            "currentPeriodStart": "2026-12-17T10:30:00.000Z",
            "currentPeriodEnd": "2027-01-17T10:30:00.000Z"
        }
    }
}
```

| Field | Meaning |
|---|---|
| `id` | The event ID. It does not change when the service sends the event again. Use it to ignore duplicates. |
| `type` | The event type. |
| `createdAt` | The time when the service created the event. |
| `data` | The event data. |

## Data

| Field | In events | Meaning |
|---|---|---|
| `planId` | All | The plan ID. |
| `subscriber` | All | `{ id, email, name, externalId }`. `externalId` is `null` for a subscriber of the pricing page. |
| `orderId` | `subscription.activated`, `subscription.cancelled`, `payment.*` | The order ID. In `subscription.cancelled`, it is `null` if a payment did not cause the cancellation. |
| `amountMinor`, `currency` | `subscription.activated`, `payment.*` | The amount of the order. |
| `providerPaymentId` | `subscription.activated`, `payment.*` | The Razorpay payment ID. Can be `null`. |
| `plan` | `subscription.*` | `{ id, name, billingInterval, features }`. |
| `subscription` | `subscription.*` | `{ status, source, currentPeriodStart, currentPeriodEnd }`. |
| `grantedBy` | `subscription.granted` | `admin` or `app`. |
| `reason` | `subscription.cancelled` | `refund`, `admin`, or `app`. |
| `refundedAmountMinor` | `payment.refunded` | The refunded amount. |
| `isFullRefund` | `payment.refunded` | `true` if Razorpay returned the full amount. |

## Delivery

| Rule | Value |
|---|---|
| Success | Any `2xx` status in 10 seconds. |
| Maximum attempts | 8 |
| Wait between attempts | 30 seconds, then 1, 2, 4, 8, 16, and 32 minutes. |
| Total time | Approximately 64 minutes. |
