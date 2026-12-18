---
title: "Cancel a subscription"
description: "POST /v1/subscribers/{externalId}/subscription/cancel: stop the access of a user now."
sidebar:
  order: 3
  badge:
    text: POST
    class: method-badge method-post
---
```http
POST /v1/subscribers/{externalId}/subscription/cancel
```

Stops the access of a user now.

:::caution
This request does not refund money. To refund a payment, use the Razorpay dashboard.
:::

## Path parameters

| Parameter | Rule |
|---|---|
| `externalId` | The user ID in your application. |

## Body

The body is optional.

| Field | Type | Necessary | Rule |
|---|---|---|---|
| `note` | string | No | The reason. Maximum 500 characters. The dashboard shows it in the history. |

## Example

```bash
curl -X POST "https://billing.example.com/v1/subscribers/user_42/subscription/cancel" \
    -H "Authorization: Bearer $BILLING_API_KEY" \
    -H "Content-Type: application/json" \
    -d '{ "note": "Account closed" }'
```

## Response

Status `200`: `{ "subscription": { … } }`. `subscription` is a [subscription object](../../#subscription-object) with `status` `cancelled`.

If the subscription is cancelled already, the request does not change it. It returns the same response.

The app gets the `subscription.cancelled` [callback event](../../callbacks/) with `reason` `app`.

## Errors

| Status | Code | Cause |
|---|---|---|
| `404` | `not_found` | The subscriber does not exist, or has no subscription. |
