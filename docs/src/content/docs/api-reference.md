---
title: "API reference"
description: "This document gives all endpoints of the service. For procedures and examples, refer to 07-integrate-your-application.md."
---
This document gives all endpoints of the service. For procedures and examples, refer to [Integrate your application](../integrate-your-application/).

All request and response bodies are JSON. All amounts are in minor units. All dates are ISO 8601 strings in UTC.

## Endpoint groups

| Path | User | Authentication |
|---|---|---|
| `/v1` | Your application servers | App API key |
| `/pay` | Customers | None |
| `/webhooks` | Razorpay | Razorpay signature |
| `/dashboard/api` | The dashboard | Session cookie |
| `/health` | Monitors | None |

## Public API

Send the app API key in one of these headers:

```text
Authorization: Bearer sk_<key id>_<secret>
X-API-Key: sk_<key id>_<secret>
```

An API key can read and change only the data of its own app.

### GET /v1/plans

Returns the plans that the app sells now. The cheapest plan is first.

Response `200`:

```json
{
    "plans": [
        {
            "id": "46344643-1d76-4c1f-af72-4bd95bd07cd8",
            "name": "Pro",
            "amountMinor": 49900,
            "currency": "INR",
            "billingInterval": "monthly",
            "features": ["Unlimited books", "Custom domain"]
        }
    ]
}
```

| Field | Type | Meaning |
|---|---|---|
| `id` | UUID | The plan ID. Use it in `POST /v1/checkout`. |
| `name` | string | The plan name. |
| `amountMinor` | integer | The price in minor units. |
| `currency` | string | The 3-letter currency code. |
| `billingInterval` | `monthly` or `yearly` | The access period that one payment gives. |
| `features` | string array | The features of the plan. Can be empty. |

### POST /v1/checkout

Starts a payment for one customer.

Request:

| Field | Type | Necessary | Rule |
|---|---|---|---|
| `planId` | UUID | Yes | A plan of this app that is for sale. |
| `customer.email` | string | Yes | A valid email address. Maximum 254 characters. |
| `customer.name` | string | No | 1 to 200 characters. |
| `customer.phone` | string | No | 7 to 20 characters: digits, spaces, dashes, and an optional `+` at the start. |
| `customer.externalId` | string | No | Your user ID. 1 to 200 characters. |

The service ignores all other fields. A client cannot set the amount.

Response `201`:

| Field | Type | Meaning |
|---|---|---|
| `orderId` | UUID | The order ID in the service. |
| `provider` | string | `razorpay`. |
| `planId` | UUID | The plan ID. |
| `amountMinor` | integer | The price of the plan. |
| `currency` | string | The currency of the plan. |
| `checkoutParams` | object | The values for the Razorpay widget: `key`, `order_id`, `amount`, `currency`, and `prefill`. |
| `statusUrl` | URL | The address of `GET /v1/orders/<orderId>`. |

If the email address is new for this app, the service creates a customer. If the customer exists, the service updates the name, the phone, and the external ID with the values that you send.

### GET /v1/orders/<orderId>

Returns the status of one order of this app.

Response `200`:

| Field | Type | Meaning |
|---|---|---|
| `orderId` | UUID | The order ID. |
| `status` | `created`, `paid`, `failed`, or `refunded` | The order status. |
| `planId` | UUID | The plan ID. |
| `amountMinor` | integer | The amount of the order. |
| `currency` | string | The currency of the order. |
| `paidAt` | date or `null` | The time of the payment. |

### GET /v1/subscription

Returns the subscription of one customer of this app. Send one of these query parameters:

| Parameter | Meaning |
|---|---|
| `externalId` | Your user ID. |
| `email` | The email address of the customer. The service ignores uppercase and lowercase. |

Response `200`:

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

If the customer never paid for this app, `subscription` is `null`.

## Pricing page endpoints

These endpoints do not need authentication.

| Method | Path | Function |
|---|---|---|
| `GET` | `/pay/<app id>` | Returns the pricing page HTML. Status `404` if the app does not exist or is archived. |
| `POST` | `/pay/<app id>/checkout` | Starts a payment from the pricing page. Body: `{ planId, name, email, phone? }`. Response `201`: `{ orderId, checkoutParams }`. |
| `GET` | `/pay/orders/<orderId>/status` | Returns `{ "status": "<order status>" }`. It does not return other order data. |

One IP address can send a maximum of 20 `POST /pay/<app id>/checkout` requests in each minute. After that, the response status is `429`.

## Callbacks

The service sends callbacks to the callback URL of the app with an HTTP `POST`.

### Headers

| Header | Value |
|---|---|
| `content-type` | `application/json` |
| `x-billing-signature` | `t=<unix seconds>,v1=<HMAC-SHA256 hex>` |

The signature is HMAC-SHA256 of `<t>.<raw body>`. The key is the callback signing secret of the app. Refer to [Integrate your application](../integrate-your-application/#procedure-d1-verify-the-signature).

### Body

| Field | Meaning |
|---|---|
| `id` | The event ID, for example `evt_6f1c2a4e-…`. It does not change when the service sends the event again. |
| `type` | `subscription.activated`, `payment.failed`, or `payment.refunded`. |
| `createdAt` | The time when the service created the event. |
| `data` | The event data. |

### Data

| Field | In events | Meaning |
|---|---|---|
| `orderId` | All | The order ID. |
| `planId` | All | The plan ID. |
| `amountMinor`, `currency` | All | The amount of the order. |
| `providerPaymentId` | All | The Razorpay payment ID. Can be `null`. |
| `customer` | All | `{ id, email, name, externalId }`. `externalId` is `null` for pricing page customers. |
| `plan` | `subscription.activated` | `{ id, name, billingInterval }`. |
| `subscription` | `subscription.activated` | `{ status, currentPeriodStart, currentPeriodEnd }`. |
| `refundedAmountMinor` | `payment.refunded` | The refunded amount. |
| `isFullRefund` | `payment.refunded` | `true` if Razorpay returned the full amount. |

### Delivery

| Rule | Value |
|---|---|
| Success | Any `2xx` status in 10 seconds. |
| Maximum attempts | 8 |
| Wait between attempts | 30 seconds, then 1, 2, 4, 8, 16, and 32 minutes. |
| Total time | Approximately 64 minutes. |

## Payment webhook

| Method | Path | Function |
|---|---|---|
| `POST` | `/webhooks/razorpay` | Razorpay sends payment events here. |

| Response | Meaning |
|---|---|
| `200 { "status": "processed" }` | The service applied the event. |
| `200 { "status": "duplicate" }` | The service applied this event before. |
| `200 { "status": "skipped", "reason": "…" }` | The service stored the event but could not apply it. |
| `400` `invalid_webhook_signature` | The signature is not correct. |
| `400` `invalid_webhook_payload` | The body is not valid JSON, or it has an unknown format. |
| `500` | An unexpected error occurred. Razorpay sends the event again. |

## Health

| Method | Path | Response |
|---|---|---|
| `GET` | `/health` | `200 { "status": "ok" }` |

## Dashboard API

The dashboard uses these endpoints. They need the `billing_session` cookie, except the `/auth` endpoints. These endpoints can change in a new version. For your applications, use the public API.

| Method | Path | Function |
|---|---|---|
| `GET` | `/dashboard/api/auth/session` | Returns `{ authenticated, needsSetup, username }`. |
| `POST` | `/dashboard/api/auth/setup` | Creates the first admin. Body: `{ username, password }`. |
| `POST` | `/dashboard/api/auth/login` | Starts a session. Body: `{ username, password }`. |
| `POST` | `/dashboard/api/auth/logout` | Stops the session. |
| `GET` | `/dashboard/api/overview` | Returns the overview data. |
| `GET` | `/dashboard/api/payments` | Returns the orders. Query: `page`, `limit`, `appId`, `status`. |
| `GET` | `/dashboard/api/customers` | Returns the customers with a subscription. Query: `page`, `limit`, `appId`. |
| `GET`, `POST` | `/dashboard/api/apps` | Lists or creates apps. |
| `GET`, `PATCH`, `DELETE` | `/dashboard/api/apps/<id>` | Reads, changes, or archives an app. |
| `POST` | `/dashboard/api/apps/<id>/api-key` | Creates a new API key and revokes the old key. |
| `GET`, `POST` | `/dashboard/api/apps/<id>/plans` | Lists or creates plans. |
| `PATCH`, `DELETE` | `/dashboard/api/plans/<id>` | Changes or archives a plan. |
| `GET`, `PUT` | `/dashboard/api/invoice-settings` | Reads or saves the invoice details. |

One IP address can send a maximum of 10 setup or sign-in requests in 15 minutes.

## Errors

Errors have this body:

```json
{ "error": { "code": "not_found", "message": "Plan 46344643-1d76-4c1f-af72-4bd95bd07cd8 not found" } }
```

| HTTP status | Code | Cause |
|---|---|---|
| 400 | `invalid_request` | A field or a parameter is not valid. The body also contains `issues`. |
| 401 | `invalid_api_key` | The API key is not there, is not correct, or was revoked. |
| 401 | `unauthenticated` | The dashboard session is not there or is not valid. |
| 401 | `invalid_credentials` | The username or the password is not correct. |
| 404 | `not_found` | The app, plan, or order does not exist, or it belongs to a different app. |
| 409 | `setup_already_done` | An admin account exists. |
| 429 | None | Too many requests. The body is plain text. |
| 502 | `provider_request_failed` | Razorpay rejected the request or did not respond. |
| 500 | `internal_error` | An unexpected error occurred. The log contains the details. |
