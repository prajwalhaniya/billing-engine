---
title: "Overview"
description: "billing-engine is a subscription and payment service. You operate it on your own server. Your applications connect to it through an HTTP API."
---
## Function

billing-engine is a subscription and payment service. You operate it on your own server. Your applications connect to it through an HTTP API.

The service does these tasks:

- It stores your apps and their plans.
- It shows a hosted pricing page for each app.
- It starts payments with Razorpay.
- It verifies and stores the payment events from Razorpay.
- It gives access to subscribers for a period.
- It sends invoices to subscribers by email.
- It sends signed events to your applications.
- It shows all payments and subscribers in one dashboard.

Your applications do one task. They ask the service if a subscriber has access, and they give the paid features.

The money goes directly to your own Razorpay account. The service does not hold money.

## Terms

These documents use these terms. Each term has only one meaning.

| Term | Meaning |
|---|---|
| Service | The billing-engine server that you operate. |
| Admin | The person who operates the service and uses the dashboard. |
| Dashboard | The web interface of the service for the admin. |
| Application | One of your software products. It connects to the service. |
| App | The record of one application in the service. Each app has its own plans, API key, callback URL, and pricing page. |
| Plan | A product that a subscriber can buy for one month or one year. |
| Feature | One line of text that tells what a plan includes. |
| Subscriber | One user of an app. Your application registers the user, or the user pays on the pricing page. In each app, the service identifies a subscriber by the external ID and by the email address. |
| External ID | The user ID of a subscriber in your application. |
| Order | One payment attempt for one plan. |
| Subscription | The access period that a subscriber has for an app. |
| Event | A payment message from Razorpay to the service. |
| Callback | A signed message from the service to your application. |
| Job | A task that the service does after a payment, for example an invoice email or a callback. |
| Minor unit | The smallest unit of a currency. For INR, the minor unit is the paisa. 100 paise are equal to 1 rupee. |

## Parts

| Part | Path | Function |
|---|---|---|
| Dashboard | `/` | The admin manages apps, plans, payments, subscribers, and invoices. |
| Dashboard API | `/dashboard/api` | The dashboard uses this API. A session cookie gives access. |
| Public API | `/v1` | Your applications use this API. An app API key gives access. |
| Pricing pages | `/pay/<app id>` | Subscribers select a plan and pay. |
| Payment webhook | `/webhooks/razorpay` | Razorpay sends payment events here. |
| Job worker | Not applicable | Sends invoice emails and callbacks. It operates in the same process. |
| Database | PostgreSQL | Stores all data. |

The service is one Node.js process and one PostgreSQL database. It needs no other services.

## Architecture

```text
 Your applications                    billing-engine service                 External
┌──────────────────┐   HTTP API    ┌────────────────────────────────┐
│ App A (server)   │──────────────▶│ /v1        public API          │
│ App B (server)   │  API key per  │ /pay       pricing pages       │──────▶ Razorpay
│ App C (server)   │  application  │ /webhooks  Razorpay events     │◀────── (payments)
└──────────────────┘               │ /          admin dashboard     │
         ▲                         │ worker     emails, callbacks   │──────▶ SMTP server
         │  signed callbacks       └───────────────┬────────────────┘        (invoices)
         └─────────────────────────────────────────┤
                                                   ▼
                                             PostgreSQL
```

## Payment flow

1. The subscriber selects a plan on the pricing page, or in your application.
2. The service creates an order with the price of the plan.
3. The service creates an order in Razorpay.
4. The Razorpay widget opens, and the subscriber pays.
5. Razorpay sends a payment event to `/webhooks/razorpay`.
6. The service verifies the signature of the event.
7. The service changes the order status to `paid`.
8. The service gives a subscription to the subscriber.
9. The service adds two jobs: an invoice email and a callback.
10. The job worker sends the invoice to the subscriber.
11. The job worker sends the `subscription.activated` callback to your application.
12. Your application asks the service if the subscriber has access.

Steps 7, 8, and 9 occur in one database transaction. If one step fails, no step has an effect. Then Razorpay sends the event again.

The Razorpay event is the source of truth. The browser result of the Razorpay widget does not give access.

## Order status

| Status | Meaning |
|---|---|
| `created` | The service created the order. The subscriber did not pay yet. |
| `paid` | Razorpay confirmed the full payment. |
| `failed` | The last payment attempt failed. The subscriber can try again with the same order. |
| `refunded` | Razorpay returned the full amount to the subscriber. |

## Subscription status

| Status | Meaning |
|---|---|
| `active` | The subscriber has access now. |
| `expired` | The access period ended. |
| `cancelled` | The payment was fully refunded. |

Refer to [Billing rules](../billing-rules/) for all rules.
