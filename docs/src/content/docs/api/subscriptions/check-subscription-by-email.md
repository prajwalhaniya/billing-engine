---
title: "Check a subscription by email"
description: "GET /v1/subscription: find if a subscriber has access, by email address or by user ID."
sidebar:
  label: "Check by email"
  order: 4
  badge:
    text: GET
    class: method-badge method-get
---
```http
GET /v1/subscription?externalId={externalId}
GET /v1/subscription?email={email}
```

Returns the subscription of one subscriber of this app. Use it when you know the email address of the subscriber, but not the user ID. For example, a subscriber of the hosted pricing page has only an email address.

This request is different from [Check a subscription](../check-subscription/):

| | Check by email | [Check a subscription](../check-subscription/) |
|---|---|---|
| Find the subscriber by | Email address or user ID | User ID only |
| No subscription | `subscription` is `null` | `status` is `none` |
| Fields | `status`, `planId`, `planName`, `currentPeriodStart`, `currentPeriodEnd` | All fields of the [subscription object](../../#subscription-object), with `features` and `source` |

To get the full subscriber and the subscription by email address, use [List subscribers](../../subscribers/list-subscribers/) with `email`.

## Query parameters

Send one of these parameters.

| Parameter | Meaning |
|---|---|
| `externalId` | The user ID in your application. |
| `email` | The email address. The service ignores uppercase and lowercase. |

## Example

```bash
curl "https://billing.example.com/v1/subscription?email=asha@example.com" \
    -H "Authorization: Bearer $BILLING_API_KEY"
```

## Response

Status `200`:

```json
{
    "subscription": {
        "status": "active",
        "planId": "46344643-1d76-4c1f-af72-4bd95bd07cd8",
        "planName": "Pro",
        "currentPeriodStart": "2026-12-17T10:30:00.000Z",
        "currentPeriodEnd": "2027-01-17T10:30:00.000Z"
    }
}
```

| Field | Meaning |
|---|---|
| `status` | `active`, `expired`, or `cancelled`. |
| `planId`, `planName` | The plan of the current period. |
| `currentPeriodStart`, `currentPeriodEnd` | The access period. |

If the subscriber has no subscription, or the app has no subscriber with this email address or user ID, `subscription` is `null`. Give paid features only if `subscription.status` is `active`.

## Errors

| Status | Code | Cause |
|---|---|---|
| `400` | `invalid_request` | You sent no parameter, or the email address is not valid. |
