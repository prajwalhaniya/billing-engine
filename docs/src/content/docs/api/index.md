---
title: "API overview"
description: "How your application servers call the billing service: base URL, API key, request format, and the shared objects."
sidebar:
  order: 0
---
Your application servers use the public API at `/v1`. This page gives the rules that apply to all requests. Each request has its own page in the sidebar.

## Base URL

Send all requests to the `PUBLIC_URL` of the service, for example:

```text
https://billing.example.com/v1
```

## Authentication

Each app has one API key. Get it in the **Integrate** tab of the app in the dashboard. Send the key in one of these headers:

```text
Authorization: Bearer sk_<key id>_<secret>
X-API-Key: sk_<key id>_<secret>
```

An API key can read and change only the data of its own app. For data of a different app, the response is `404`.

:::caution
Send the API key only from your server. Do not put it in browser code or in a mobile app. Other persons can read it there.
:::

## Request format

- Request and response bodies are JSON. Send `Content-Type: application/json` with a body.
- All amounts are integers in minor units. For INR, `49900` is ₹499.
- All dates are ISO 8601 strings in UTC, for example `2027-01-17T10:30:00.000Z`.
- In the paths, `{externalId}` is the user ID in your application. Encode it with `encodeURIComponent` if it can contain special characters.

## Pagination

A request that returns a list gives one page at a time. It uses a cursor:

1. Send the first request without `cursor`. Optional: send `limit`, 1 to 100. The default is 25.
2. Read `nextCursor` in the response.
3. If `nextCursor` is not `null`, send the same request again with `cursor` set to `nextCursor`.
4. Stop when `nextCursor` is `null`. That is the last page.

```json
{
    "subscribers": [ … ],
    "nextCursor": "eyJjcmVhdGVkQXQiOiIyMDI2LTEyLTE4…"
}
```

The cursor marks a position in the list. If new items are added while you read the pages, you do not get an item two times, and you do not miss an item. New items come at the end.

Do not change or make a cursor. Use only the `nextCursor` of the previous response, with the same filters. A cursor that is not valid gives `400 invalid_request`.

## Requests

| Request | Function |
|---|---|
| [`PUT /v1/subscribers/{externalId}`](subscribers/register-subscriber/) | Register or update a user. |
| [`GET /v1/subscribers/{externalId}`](subscribers/get-subscriber/) | Get a user and the subscription. |
| [`GET /v1/subscribers`](subscribers/list-subscribers/) | List all users page by page, or find users by email address or phone number. |
| [`GET /v1/subscribers/{externalId}/subscription`](subscriptions/check-subscription/) | Find if a user has access. |
| [`POST /v1/subscribers/{externalId}/subscription`](subscriptions/grant-access/) | Give access without a payment. |
| [`POST /v1/subscribers/{externalId}/subscription/cancel`](subscriptions/cancel-subscription/) | Stop the access. |
| [`GET /v1/plans`](payments/list-plans/) | List the plans that the app sells. |
| [`POST /v1/checkout`](payments/start-checkout/) | Start a payment. |
| [`GET /v1/orders/{orderId}`](payments/get-order/) | Get the status of a payment. |

## Objects

These objects occur in more than one response.

### Subscriber object

```json
{
    "id": "b9ac9435-8380-4ed5-98b5-95a005cf699b",
    "externalId": "user_42",
    "email": "asha@example.com",
    "name": "Asha Rao",
    "phone": "+91 98450 12345",
    "createdAt": "2026-12-18T06:26:17.462Z"
}
```

| Field | Type | Meaning |
|---|---|---|
| `id` | UUID | The ID of the subscriber in the service. |
| `externalId` | string or `null` | The user ID in your application. It is `null` for a subscriber of the pricing page that your application did not register. |
| `email` | string | The email address, in lowercase. |
| `name` | string or `null` | The name. |
| `phone` | string or `null` | The phone number, as the user typed it. |
| `createdAt` | date | The time when the service created the subscriber. |

### Subscription object

```json
{
    "status": "active",
    "planId": "46344643-1d76-4c1f-af72-4bd95bd07cd8",
    "planName": "Pro",
    "features": ["Unlimited links", "Custom domain"],
    "currentPeriodStart": "2026-12-17T10:30:00.000Z",
    "currentPeriodEnd": "2027-01-17T10:30:00.000Z",
    "source": "payment",
    "cancelledAt": null
}
```

| Field | Type | Meaning |
|---|---|---|
| `status` | string | `active`: the user has access now. `expired`: the period ended. `cancelled`: a refund, an admin, or your application stopped the access. `none`: the user has no subscription. |
| `planId` | UUID or `null` | The plan of the current period. |
| `planName` | string or `null` | The name of the plan. |
| `features` | string array | The features of the plan. It is empty for `none`. |
| `currentPeriodStart` | date or `null` | The start of the access period. |
| `currentPeriodEnd` | date or `null` | The end of the access period. |
| `source` | string or `null` | `payment`: a payment set the period. `manual`: an admin or your application gave the access. |
| `cancelledAt` | date or `null` | The time of the cancellation. |

Give access only if `status` is `active`.

## Errors

All errors have the same format. Refer to [Errors](errors/).
