---
title: "List subscribers"
description: "GET /v1/subscribers: list all users of your app page by page, or find them by email address or phone number."
sidebar:
  order: 3
  badge:
    text: GET
    class: method-badge method-get
---
```http
GET /v1/subscribers
GET /v1/subscribers?email={email}
GET /v1/subscribers?phone={phone}
```

Returns the subscribers of this app, page by page. Each item contains the subscriber and the subscription.

- Without a filter, the request lists all subscribers. Use it to copy your subscribers to a different system.
- With `email` or `phone`, the request finds subscribers. Use it when you do not have the user ID, for example in a support tool.

The list is in the order of registration: the oldest subscriber is first. The response is [paginated](../../#pagination).

## Query parameters

All parameters are optional. Send `email` or `phone`, not both.

| Parameter | Rule | Function |
|---|---|---|
| `limit` | 1 to 100. Default 25. | The maximum number of items on the page. |
| `cursor` | The `nextCursor` of the previous page. | Gets the next page. Do not send it for the first page. |
| `email` | A valid email address. | Returns the subscriber with this email address. The service ignores uppercase and lowercase. The result has 0 or 1 item. |
| `phone` | Minimum 7 digits. Maximum 20 characters. | Returns the subscribers with this phone number. Refer to [Phone match](#phone-match). |

### Phone match

The service compares only the digits. If one number is shorter, it must be the end of the other number. Examples for the stored number `+91 98450 12345`:

| Query | Result |
|---|---|
| `phone=9845012345` | Found. |
| `phone=98450-12345` | Found. |
| `phone=%2B919845012345` | Found. Encode `+` as `%2B` in a query string. |
| `phone=9845099999` | Not found. |

:::note
Phone numbers are not unique. Two subscribers can have the same number. Examine all the items.
:::

## Examples

The first page of all subscribers:

```bash
curl "https://billing.example.com/v1/subscribers?limit=100" \
    -H "Authorization: Bearer $BILLING_API_KEY"
```

The next page. Send the `nextCursor` of the previous response:

```bash
curl "https://billing.example.com/v1/subscribers?limit=100&cursor=eyJjcmVhdGVkQXQiOiIyMDI2LTEyLTE4…" \
    -H "Authorization: Bearer $BILLING_API_KEY"
```

Find a subscriber by email address:

```bash
curl "https://billing.example.com/v1/subscribers?email=asha@example.com" \
    -H "Authorization: Bearer $BILLING_API_KEY"
```

Node.js, all pages:

```js
export async function* allSubscribers() {
    let cursor = null;
    do {
        const query = new URLSearchParams({ limit: "100", ...(cursor && { cursor }) });
        const response = await fetch(`${SERVICE_URL}/v1/subscribers?${query}`, {
            headers: { Authorization: `Bearer ${API_KEY}` },
        });
        const page = await response.json();
        yield* page.subscribers;
        cursor = page.nextCursor;
    } while (cursor);
}
```

## Response

Status `200`:

```json
{
    "subscribers": [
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
    ],
    "nextCursor": "eyJjcmVhdGVkQXQiOiIyMDI2LTEyLTE4IDA2OjI2OjE3LjQ2MjEyMyswMCIsImlkIjoiYjlhYzk0MzUifQ"
}
```

| Field | Meaning |
|---|---|
| `subscribers` | The items on this page. If nothing matches, the list is empty. The status is not `404`. |
| `subscribers[].subscriber` | A [subscriber object](../../#subscriber-object). |
| `subscribers[].subscription` | A [subscription object](../../#subscription-object). |
| `nextCursor` | Send it as `cursor` to get the next page. It is `null` on the last page. |

## Errors

| Status | Code | Cause |
|---|---|---|
| `400` | `invalid_request` | `limit` is not 1 to 100, `cursor` is not valid, you sent both `email` and `phone`, the email address is not valid, or the phone number has fewer than 7 digits. |
