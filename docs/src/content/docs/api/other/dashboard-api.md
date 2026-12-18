---
title: "Dashboard API"
description: "The endpoints that the dashboard uses. Do not use them in your applications."
sidebar:
  order: 4
---
The dashboard uses these endpoints. They need the `billing_session` cookie, except the `/auth` endpoints.

:::caution
These endpoints can change in a new version. For your applications, use the [public API](../../).
:::

| Method | Path | Function |
|---|---|---|
| `GET` | `/dashboard/api/auth/session` | Returns `{ authenticated, needsSetup, username }`. |
| `POST` | `/dashboard/api/auth/setup` | Creates the first admin. Body: `{ username, password }`. |
| `POST` | `/dashboard/api/auth/login` | Starts a session. Body: `{ username, password }`. |
| `POST` | `/dashboard/api/auth/logout` | Stops the session. |
| `GET` | `/dashboard/api/overview` | Returns the overview data. |
| `GET` | `/dashboard/api/payments` | Returns the orders. Query: `page`, `limit`, `appId`, `status`. |
| `GET` | `/dashboard/api/subscribers` | Returns all subscribers, with or without a subscription. Query: `page`, `limit`, `appId`, `search`. `search` finds text in the email address, the name, or the `externalId`. |
| `GET`, `PATCH` | `/dashboard/api/subscribers/{id}` | Reads or changes a subscriber. `GET` returns `{ subscriber, subscription }`. `PATCH` body: `{ email?, name?, phone?, externalId? }`. |
| `GET` | `/dashboard/api/subscribers/{id}/payments` | Returns the payments of a subscriber, newest first. Query: `page`, `limit`. |
| `GET` | `/dashboard/api/subscribers/{id}/changes` | Returns the history of the subscription, newest first. Query: `page`, `limit`. |
| `POST` | `/dashboard/api/subscribers/{id}/subscription` | Gives access without a payment. Body: `{ planId, endsAt, note? }`. |
| `POST` | `/dashboard/api/subscribers/{id}/subscription/cancel` | Stops the access now. Body: `{ note? }`. |
| `GET`, `POST` | `/dashboard/api/apps` | Lists or creates apps. |
| `GET`, `PATCH`, `DELETE` | `/dashboard/api/apps/{id}` | Reads, changes, or archives an app. |
| `POST` | `/dashboard/api/apps/{id}/api-key` | Creates a new API key and revokes the old key. |
| `GET`, `POST` | `/dashboard/api/apps/{id}/plans` | Lists or creates plans. |
| `PATCH`, `DELETE` | `/dashboard/api/plans/{id}` | Changes or archives a plan. |
| `GET`, `PUT` | `/dashboard/api/invoice-settings` | Reads or saves the invoice details. |

The list endpoints use page numbers, because the dashboard shows them. Send `page` (from 1) and `limit` (1 to 100, default 25). The response is `{ data, page, limit, total, totalPages }`.

One IP address can send a maximum of 10 setup or sign-in requests in 15 minutes.
