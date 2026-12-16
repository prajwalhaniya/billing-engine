---
title: "Integrate your application"
description: "This document tells you how to connect your application to the billing-engine service. Your application can use any programming language. The examples use curl, Node.js, and Python."
---
This document tells you how to connect your application to the billing-engine service. Your application can use any programming language. The examples use `curl`, Node.js, and Python.

## Before you start

Make sure that you have these items:

| Item | Where to get it |
|---|---|
| The service URL | The `PUBLIC_URL` of your service, for example `https://pay.example.com`. This document calls it `<SERVICE_URL>`. |
| An app in the service | Dashboard > **Apps** > **New app**. Refer to [Dashboard](../dashboard/#procedure-2-add-an-app). |
| One or more plans | The **Plans** tab of the app. |
| The app API key | The **Integrate** tab > **Create API key**. The key starts with `sk_`. |
| The callback signing secret | The **Integrate** tab. The secret starts with `whsec_`. |

:::caution
Keep the API key and the signing secret only on your server. Do not put them in browser code or in a mobile app. Other persons can read them there and use them to read your customer data.
:::

## Integration methods

Select one method to sell. Then add access checks. Callbacks are optional, but recommended.

| Method | Your work | Use it when |
|---|---|---|
| A. Hosted pricing page | Add one link. | You want the fastest integration. |
| B. Checkout from your interface | Call one API. Open the Razorpay widget. | You want the payment inside your own page. |
| C. Access check | Call one API. | Always. Your application must know who paid. |
| D. Callback events | Get signed events. | You want to know about payments immediately. |

## Identify your users

The service identifies a customer by the email address in each app. You can also give an `externalId`. The `externalId` is the user ID in your application.

- Method B can send the `externalId`. Then you can find the customer by your own user ID.
- Method A cannot send the `externalId`. The customer types the email address on the pricing page. Then you must find the customer by email address.

The service changes each email address to lowercase before it stores or finds it.

## Method A: Use the hosted pricing page

1. Open the **Integrate** tab of the app.
2. Copy the pricing page URL. It has this format:

    ```text
    <SERVICE_URL>/pay/<app id>
    ```

3. Add the URL to your application, for example on an **Upgrade** button.
4. Tell your users to type the same email address that they use in your application.
5. Do the access check with the email address. Refer to [Method C](#method-c-find-if-a-user-has-access).

The pricing page does not send the customer back to your application. It shows a confirmation message after the payment. Use callbacks (Method D) or the access check to update your application.

## Method B: Start a checkout from your interface

This method has three parts: your server, your frontend, and the status check.

### Procedure B1: Get the plans

1. Send this request from your server:

    ```bash
    curl <SERVICE_URL>/v1/plans \
        -H "Authorization: Bearer $BILLING_API_KEY"
    ```

2. Read the response:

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

3. Show the plans in your interface.

`amountMinor` is in the smallest unit of the currency. For INR, divide by 100 to get rupees. `49900` is ₹499.

The response contains only the plans that are for sale now.

### Procedure B2: Start the checkout on your server

1. When the user selects a plan, send this request from your server:

    ```bash
    curl -X POST <SERVICE_URL>/v1/checkout \
        -H "Authorization: Bearer $BILLING_API_KEY" \
        -H "Content-Type: application/json" \
        -d '{
            "planId": "46344643-1d76-4c1f-af72-4bd95bd07cd8",
            "customer": {
                "email": "asha@example.com",
                "name": "Asha Rao",
                "phone": "+91 98765 43210",
                "externalId": "user_42"
            }
        }'
    ```

2. Make sure that the response status is `201`.
3. Send `orderId` and `checkoutParams` from the response to your frontend:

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
            "prefill": { "email": "asha@example.com", "name": "Asha Rao", "contact": "+91 98765 43210" }
        },
        "statusUrl": "<SERVICE_URL>/v1/orders/ca41bd15-e415-4380-8777-3275cab16565"
    }
    ```

The request body has these fields:

| Field | Necessary | Rule |
|---|---|---|
| `planId` | Yes | The `id` of a plan from Procedure B1. |
| `customer.email` | Yes | A valid email address. |
| `customer.name` | No | Maximum 200 characters. |
| `customer.phone` | No | 7 to 20 characters: digits, spaces, dashes, and an optional `+` at the start. |
| `customer.externalId` | No | Your user ID. Maximum 200 characters. |

The client cannot set the price. The service always uses the price of the plan.

Node.js example for your server:

```js
const SERVICE_URL = process.env.BILLING_SERVICE_URL;
const API_KEY = process.env.BILLING_API_KEY;

export async function startCheckout(user, planId) {
    const response = await fetch(`${SERVICE_URL}/v1/checkout`, {
        method: "POST",
        headers: { Authorization: `Bearer ${API_KEY}`, "Content-Type": "application/json" },
        body: JSON.stringify({
            planId,
            customer: { email: user.email, name: user.name, externalId: String(user.id) },
        }),
    });
    const body = await response.json();
    if (!response.ok) {
        throw new Error(`Checkout failed: ${body.error.code} ${body.error.message}`);
    }
    return { orderId: body.orderId, checkoutParams: body.checkoutParams };
}
```

### Procedure B3: Open the Razorpay widget in your frontend

1. Add the Razorpay script to the page:

    ```html
    <script src="https://checkout.razorpay.com/v1/checkout.js"></script>
    ```

2. Open the widget with `checkoutParams`:

    ```js
    const { orderId, checkoutParams } = await startCheckoutOnYourServer(planId);

    const widget = new Razorpay({
        ...checkoutParams,
        name: "Your product name",
        handler: () => waitForPayment(orderId),
    });
    widget.open();
    ```

3. After the customer pays, ask your server for the order status. Refer to Procedure B4.

:::caution
Do not give access in the Razorpay `handler` function. The handler runs in the browser, and a customer can change it. Give access only after the service confirms the payment.
:::

### Procedure B4: Get the order status

1. Send this request from your server:

    ```bash
    curl <SERVICE_URL>/v1/orders/<orderId> \
        -H "Authorization: Bearer $BILLING_API_KEY"
    ```

2. Read `status` in the response:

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

3. If the status is `created`, wait 2 seconds and send the request again.
4. Stop when the status is `paid` or `failed`, or after 60 seconds.

| Status | Meaning |
|---|---|
| `created` | The service did not get the payment confirmation yet. |
| `paid` | Razorpay confirmed the full payment. |
| `failed` | The last payment attempt failed. The customer can try again. |
| `refunded` | Razorpay returned the full amount to the customer. |

An API key can read only the orders of its own app. For an order of a different app, the response status is `404`.

## Method C: Find if a user has access

1. Send one of these requests from your server:

    ```bash
    curl "<SERVICE_URL>/v1/subscription?externalId=user_42" \
        -H "Authorization: Bearer $BILLING_API_KEY"

    curl "<SERVICE_URL>/v1/subscription?email=asha@example.com" \
        -H "Authorization: Bearer $BILLING_API_KEY"
    ```

2. Read `subscription` in the response:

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

3. Give access only if `subscription.status` is `active`.

| Value | Meaning |
|---|---|
| `active` | The customer has access now. |
| `expired` | The access period ended. The customer must pay again. |
| `cancelled` | The payment was fully refunded. |
| `subscription` is `null` | The customer never paid for this app. |

Use `planId` or `planName` to select the features that the user gets in your application.

Node.js example:

```js
export async function hasActiveSubscription(userId) {
    const url = `${SERVICE_URL}/v1/subscription?externalId=${encodeURIComponent(userId)}`;
    const response = await fetch(url, { headers: { Authorization: `Bearer ${API_KEY}` } });
    const { subscription } = await response.json();
    return subscription?.status === "active";
}
```

Do the check when the user signs in, or when the user opens a paid feature. You can keep the result for a short time, for example 60 seconds. Do not keep it after `currentPeriodEnd`.

## Method D: Get callback events

The service sends an event to the callback URL of the app when a payment changes. Set the callback URL in the **Settings** tab of the app.

### Event types

| Event | Time |
|---|---|
| `subscription.activated` | A payment succeeded. The customer has access now. |
| `payment.failed` | A payment attempt failed. |
| `payment.refunded` | Razorpay processed a refund. |

### Event format

The service sends an HTTP `POST` with a JSON body:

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
        "customer": { "id": "…", "email": "asha@example.com", "name": "Asha Rao", "externalId": "user_42" },
        "plan": { "id": "46344643-1d76-4c1f-af72-4bd95bd07cd8", "name": "Pro", "billingInterval": "monthly" },
        "subscription": {
            "status": "active",
            "currentPeriodStart": "2026-12-17T10:30:00.000Z",
            "currentPeriodEnd": "2027-01-17T10:30:00.000Z"
        }
    }
}
```

| Event | Fields in `data` |
|---|---|
| `subscription.activated` | `orderId`, `planId`, `amountMinor`, `currency`, `providerPaymentId`, `customer`, `plan`, `subscription` |
| `payment.failed` | `orderId`, `planId`, `amountMinor`, `currency`, `providerPaymentId`, `customer` |
| `payment.refunded` | `orderId`, `planId`, `amountMinor`, `currency`, `providerPaymentId`, `customer`, `refundedAmountMinor`, `isFullRefund` |

`customer.externalId` is `null` if the customer paid on the hosted pricing page.

### Procedure D1: Verify the signature

:::caution
Verify the signature of each event before you use it. Other persons can send false events to your callback URL.
:::

Each event has the header `x-billing-signature`:

```text
x-billing-signature: t=1765967402,v1=5d41402abc4b2a76b9719d911017c592...
```

`t` is the time of the signature in seconds. `v1` is an HMAC-SHA256 signature in hexadecimal.

1. Read the raw request body as text. Do not parse the JSON first.
2. Read `t` and `v1` from the header.
3. Make sure that `t` is not older than 5 minutes.
4. Calculate HMAC-SHA256 with the signing secret as the key. The message is `t`, a period, and the raw body: `<t>.<raw body>`.
5. Change the result to lowercase hexadecimal.
6. Compare the result with `v1`. Use a timing-safe comparison.
7. If the signatures are different, send status `400` and stop.

Node.js with Express. The `billing-engine` package contains `verifyAppWebhook`:

```js
import express from "express";
import { verifyAppWebhook } from "billing-engine";

app.post("/billing-events", express.text({ type: "application/json" }), async (request, response) => {
    const isGenuine = verifyAppWebhook({
        rawBody: request.body,
        signatureHeader: request.header("x-billing-signature"),
        secret: process.env.BILLING_WEBHOOK_SECRET,
    });
    if (!isGenuine) {
        response.status(400).end();
        return;
    }

    const event = JSON.parse(request.body);
    await handleBillingEvent(event);
    response.status(200).end();
});
```

Python with Flask, without extra packages:

```python
import hashlib, hmac, json, os, re, time
from flask import Flask, request

app = Flask(__name__)
SECRET = os.environ["BILLING_WEBHOOK_SECRET"].encode()

def is_genuine(raw_body: bytes, header: str) -> bool:
    match = re.fullmatch(r"t=(\d+),v1=([0-9a-f]{64})", header or "")
    if not match or abs(time.time() - int(match[1])) > 300:
        return False
    expected = hmac.new(SECRET, match[1].encode() + b"." + raw_body, hashlib.sha256).hexdigest()
    return hmac.compare_digest(expected, match[2])

@app.post("/billing-events")
def billing_events():
    if not is_genuine(request.get_data(), request.headers.get("x-billing-signature")):
        return "", 400
    event = json.loads(request.get_data())
    handle_billing_event(event)
    return "", 200
```

### Procedure D2: Process the event

1. Find the user. Use `data.customer.externalId`. If it is `null`, use `data.customer.email`.
2. Make sure that you did not process an event with the same `id` before. If you did, send status `200` and stop.
3. Do the change in your application. For example, for `subscription.activated`, give the user the features of `data.plan`.
4. Record the event `id`.
5. Send a `2xx` status.

The service waits a maximum of 10 seconds for your response. If your work takes longer, send the response first. Then do the work in the background.

### Retries

If your callback URL does not send a `2xx` status in 10 seconds, the service sends the same event again. The event `id` does not change.

The service tries a maximum of 8 times in approximately 64 minutes:

| After attempt | Wait before the next attempt |
|---|---|
| 1 | 30 seconds |
| 2 | 1 minute |
| 3 | 2 minutes |
| 4 | 4 minutes |
| 5 | 8 minutes |
| 6 | 16 minutes |
| 7 | 32 minutes |

After 8 attempts, the service stops. The dashboard cannot send a stopped event again. To send it again, the admin can use [Operations](../operations/#procedure-4-send-a-failed-job-again). Also use the access check (Method C). The access check always gives the current state.

## Errors

For all endpoints and fields, refer to [API reference](../api-reference/).

All errors from the `/v1` API have this format:

```json
{ "error": { "code": "not_found", "message": "Plan 46344643-1d76-4c1f-af72-4bd95bd07cd8 not found" } }
```

| HTTP status | Code | Cause | Corrective action |
|---|---|---|---|
| 400 | `invalid_request` | A field is not valid. The response also contains `issues`. | Correct the field that `message` gives. |
| 401 | `invalid_api_key` | The API key is not there, is not correct, or was rotated. | Use the current key from the **Integrate** tab. |
| 404 | `not_found` | The plan or the order does not exist in this app, or the plan is not for sale. | Get the plan IDs again with `GET /v1/plans`. |
| 502 | `provider_request_failed` | Razorpay rejected the request or did not respond. | Try again. If the error continues, examine the Razorpay keys of the service. |
| 500 | `internal_error` | An unexpected error occurred in the service. | Try again. Examine the log of the service. |

## Test the integration

1. Use Razorpay test keys in the service.
2. Start a checkout with Method A or Method B.
3. Pay with a Razorpay test card or test UPI ID.
4. Make sure that the order status changes to `paid`.
5. Make sure that the access check gives `active`.
6. If you use callbacks, make sure that your callback URL gets `subscription.activated`.

The service must reach your callback URL. For a test on your computer, use a tunnel service that gives your local server a public HTTPS URL.

## Checklist

- [ ] The API key and the signing secret are only on your server.
- [ ] Your application sends `externalId` with each checkout, or your users use the same email address.
- [ ] Your application gives access only after the service confirms the payment.
- [ ] Your callback endpoint verifies the signature.
- [ ] Your callback endpoint ignores an event `id` that it processed before.
- [ ] Your callback endpoint responds in less than 10 seconds.
- [ ] Your application uses the access check, not only the callbacks.
