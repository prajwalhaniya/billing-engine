---
title: "Check a subscription"
description: "GET /v1/subscribers/{externalId}/subscription: find if a user has access now."
sidebar:
  order: 1
  badge:
    text: GET
    class: method-badge method-get
---
```http
GET /v1/subscribers/{externalId}/subscription
```

Returns the subscription of one user. Use this request for the access check: give the paid features only if `status` is `active`.

This request never returns `404`. If the user is not registered, or has no subscription, `status` is `none`.

## Path parameters

| Parameter | Rule |
|---|---|
| `externalId` | The user ID in your application. |

## Example

```bash
curl "https://billing.example.com/v1/subscribers/user_42/subscription" \
    -H "Authorization: Bearer $BILLING_API_KEY"
```

Node.js:

```js
export async function hasActiveSubscription(userId) {
    const url = `${SERVICE_URL}/v1/subscribers/${encodeURIComponent(userId)}/subscription`;
    const response = await fetch(url, { headers: { Authorization: `Bearer ${API_KEY}` } });
    const { subscription } = await response.json();
    return subscription.status === "active";
}
```

## Response

Status `200`:

```json
{
    "subscription": {
        "status": "active",
        "planId": "46344643-1d76-4c1f-af72-4bd95bd07cd8",
        "planName": "Pro",
        "features": ["Unlimited links", "Custom domain"],
        "currentPeriodStart": "2026-12-17T10:30:00.000Z",
        "currentPeriodEnd": "2027-01-17T10:30:00.000Z",
        "source": "payment",
        "cancelledAt": null
    }
}
```

`subscription` is a [subscription object](../../#subscription-object).

Response for a user without a subscription:

```json
{
    "subscription": {
        "status": "none",
        "planId": null,
        "planName": null,
        "features": [],
        "currentPeriodStart": null,
        "currentPeriodEnd": null,
        "source": null,
        "cancelledAt": null
    }
}
```

## Use the result

| `status` | Give paid features | Meaning |
|---|---|---|
| `active` | Yes | The user has access until `currentPeriodEnd`. |
| `expired` | No | The period ended. The user must pay again. |
| `cancelled` | No | A full refund, an admin, or your application stopped the access. |
| `none` | No | The user has no subscription. |

Use `planId` or `features` to select the features that the user gets.

You can keep the result for a short time, for example 60 seconds. Do not keep it after `currentPeriodEnd`.
