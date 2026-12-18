---
title: "Get a subscriber"
description: "GET /v1/subscribers/{externalId}: get one user of your app and the subscription."
sidebar:
  order: 2
  badge:
    text: GET
    class: method-badge method-get
---
```http
GET /v1/subscribers/{externalId}
```

Returns the subscriber that has this `externalId`, and the subscription of that subscriber.

To find only if the user has access, use [Check a subscription](../../subscriptions/check-subscription/). That request does not return `404` for a user that is not registered.

## Path parameters

| Parameter | Rule |
|---|---|
| `externalId` | The user ID in your application. |

## Example

```bash
curl "https://billing.example.com/v1/subscribers/user_42" \
    -H "Authorization: Bearer $BILLING_API_KEY"
```

## Response

Status `200`:

```json
{
    "subscriber": {
        "id": "b9ac9435-8380-4ed5-98b5-95a005cf699b",
        "externalId": "user_42",
        "email": "asha@example.com",
        "name": "Asha Rao",
        "phone": "+91 98450 12345",
        "createdAt": "2026-12-18T06:26:17.462Z"
    },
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

| Field | Meaning |
|---|---|
| `subscriber` | A [subscriber object](../../#subscriber-object). |
| `subscription` | A [subscription object](../../#subscription-object). If the user has no subscription, `status` is `none`. |

## Errors

| Status | Code | Cause |
|---|---|---|
| `404` | `not_found` | The app has no subscriber with this `externalId`. |
