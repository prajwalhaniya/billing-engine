---
title: "Grant access"
description: "POST /v1/subscribers/{externalId}/subscription: give a user access to a plan without a payment."
sidebar:
  order: 2
  badge:
    text: POST
    class: method-badge method-post
---
```http
POST /v1/subscribers/{externalId}/subscription
```

Gives a user access to a plan until a date, without a payment. Use it for a trial, a partner account, or a support case.

If the user has a subscription, this request replaces its plan and its end date.

Register the user first with [Register a subscriber](../../subscribers/register-subscriber/).

## Path parameters

| Parameter | Rule |
|---|---|
| `externalId` | The user ID in your application. |

## Body

| Field | Type | Necessary | Rule |
|---|---|---|---|
| `planId` | UUID | Yes | A plan of this app. A plan that is not for sale is permitted. An archived plan is not permitted. |
| `endsAt` | date | Yes | The end of the access. It must be in the future. Include the time zone, for example `Z`. |
| `note` | string | No | Maximum 500 characters. The dashboard shows it in the history of the subscriber. |

## Example

```bash
curl -X POST "https://billing.example.com/v1/subscribers/user_42/subscription" \
    -H "Authorization: Bearer $BILLING_API_KEY" \
    -H "Content-Type: application/json" \
    -d '{ "planId": "46344643-1d76-4c1f-af72-4bd95bd07cd8", "endsAt": "2027-01-01T00:00:00Z", "note": "14 day trial" }'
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
        "currentPeriodStart": "2026-12-18T06:26:17.729Z",
        "currentPeriodEnd": "2027-01-01T00:00:00.000Z",
        "source": "manual",
        "cancelledAt": null
    }
}
```

`subscription` is a [subscription object](../../#subscription-object). `source` is `manual`.

## Rules

- If the user has an active period for the same plan, the start date does not change. Only the end date changes.
- In all other conditions, the new period starts now.
- If the user pays for the same plan before `endsAt`, the service adds the paid period to the end of this period.
- The app gets the `subscription.granted` [callback event](../../callbacks/).

## Errors

| Status | Code | Cause |
|---|---|---|
| `400` | `invalid_request` | A field is not valid, or `endsAt` is not in the future. |
| `404` | `not_found` | The subscriber does not exist, or the plan does not exist in this app. |
