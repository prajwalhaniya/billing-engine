---
title: "Pricing page endpoints"
description: "The endpoints of the hosted pricing page. They need no authentication."
sidebar:
  order: 1
---
The hosted pricing page uses these endpoints. They need no authentication. Your application does not call them. Refer to [Pricing page](../../../pricing-page/).

| Method | Path | Function |
|---|---|---|
| `GET` | `/pay/{appId}` | Returns the pricing page HTML. Status `404` if the app does not exist or is archived. |
| `POST` | `/pay/{appId}/checkout` | Starts a payment from the pricing page. Body: `{ planId, name, email, phone? }`. Response `201`: `{ orderId, checkoutParams }`. |
| `GET` | `/pay/orders/{orderId}/status` | Returns `{ "status": "<order status>" }`. It does not return other order data. |

One IP address can send a maximum of 20 `POST /pay/{appId}/checkout` requests in each minute. After that, the response status is `429`.
