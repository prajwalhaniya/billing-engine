---
title: "Payment webhook"
description: "POST /webhooks/razorpay: Razorpay sends payment events here."
sidebar:
  order: 2
  badge:
    text: POST
    class: method-badge method-post
---
```http
POST /webhooks/razorpay
```

Razorpay sends payment events to this endpoint. Your application does not call it. To set it up, refer to [Razorpay](../../../razorpay/).

The service verifies the `x-razorpay-signature` header with the raw body.

## Responses

| Response | Meaning |
|---|---|
| `200 { "status": "processed" }` | The service applied the event. |
| `200 { "status": "duplicate" }` | The service applied this event before. |
| `200 { "status": "skipped", "reason": "…" }` | The service stored the event but could not apply it. |
| `400` `invalid_webhook_signature` | The signature is not correct. |
| `400` `invalid_webhook_payload` | The body is not valid JSON, or it has an unknown format. |
| `500` | An unexpected error occurred. Razorpay sends the event again. |
