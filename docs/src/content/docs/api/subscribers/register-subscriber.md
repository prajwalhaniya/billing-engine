---
title: "Register a subscriber"
description: "PUT /v1/subscribers/{externalId}: create or update one user of your app."
sidebar:
  order: 1
  badge:
    text: PUT
    class: method-badge method-put
---
```http
PUT /v1/subscribers/{externalId}
```

Creates a subscriber, or updates the subscriber that has this `externalId`. Send this request when a user signs up, and again when the user changes the email address, the name, or the phone number.

You can send the same request more than one time. It does not create a second subscriber.

## Path parameters

| Parameter | Rule |
|---|---|
| `externalId` | The user ID in your application. 1 to 200 characters. |

## Body

| Field | Type | Necessary | Rule |
|---|---|---|---|
| `email` | string | Yes | A valid email address. The service changes it to lowercase. |
| `name` | string | No | 1 to 200 characters. |
| `phone` | string | No | 7 to 20 characters: digits, spaces, dashes, and an optional `+` at the start. |

## Example

```bash
curl -X PUT "https://billing.example.com/v1/subscribers/user_42" \
    -H "Authorization: Bearer $BILLING_API_KEY" \
    -H "Content-Type: application/json" \
    -d '{ "email": "asha@example.com", "name": "Asha Rao", "phone": "+91 98450 12345" }'
```

## Response

Status `201` for a new subscriber. Status `200` for an updated subscriber.

```json
{
    "subscriber": {
        "id": "b9ac9435-8380-4ed5-98b5-95a005cf699b",
        "externalId": "user_42",
        "email": "asha@example.com",
        "name": "Asha Rao",
        "phone": "+91 98450 12345",
        "createdAt": "2026-12-18T06:26:17.462Z"
    }
}
```

`subscriber` is a [subscriber object](../../#subscriber-object).

## Rules

1. If a subscriber has this `externalId`, the service updates it. If you do not send `name` or `phone`, the old value stays.
2. If no subscriber has this `externalId`, but a subscriber with this email address has no `externalId`, the service adds the `externalId` to that subscriber. This connects a subscriber of the pricing page to your user.
3. In all other conditions, the service creates a subscriber.

## Errors

| Status | Code | Cause |
|---|---|---|
| `400` | `invalid_request` | A field is not valid. |
| `409` | `conflict` | A different subscriber of the app has this email address. |
