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

## What you can do today

This section tells you, in simple words, what billing-engine can do for you now.

### Sell your products

- Add all of your products in one place. Each product is an "app".
- Make plans for each app. A plan has a name, a price, and a list of features. It is monthly or yearly.
- Share a ready-made pricing page for each app. You only share a link. You do not write code.
- Or put a "Buy" button inside your own app.
- Take payments with Razorpay. The money goes straight to your Razorpay account.
- Stop selling a plan for some time, and sell it again later.

### Know who has access

- Keep a list of the users of each app. These users are "subscribers".
- Let your app ask one question: "Does this user have access now?" The answer also tells the plan, its features, and the end date.
- Find a user by your own user ID, by email address, or by phone number.
- Get all users of an app, page by page, also when there are thousands.
- When a user pays early for the same plan, the new days are added to the end. The user does not lose days.
- When you refund the full payment, the access stops by itself.

### Manage users by hand

- Give free access until a date that you choose. For example, a trial or a partner account.
- Give more days to a user.
- Stop the access of a user.
- Change the email address, the name, or the phone number of a user.
- See the history of each user: what changed, when, who did it, and why.

You can do these tasks in the dashboard. Your app can also do them through the API.

### Keep everyone informed

- Each user gets an invoice by email after each payment. The invoice shows your business details and your tax number.
- Your app gets a message when a user pays, gets free access, loses access, has a failed payment, or gets a refund.

### See how your business is doing

- See the money that you got in the last 30 days and in total.
- See the money that each app made.
- See the number of users that have access now.
- See all payments of all apps. Filter them by app or by status.
- See all users of all apps. Search them by email address, name, or user ID.

### Not available yet

| Not available | What to do now |
|---|---|
| Automatic renewal. The service does not charge a user again at the end of a period. | The user pays again for each new period. |
| Coupons and discounts. | Make a cheaper plan, or give free access by hand. |
| A credit when a user changes to a different plan. | Give extra days by hand if necessary. |
| Refunds from the dashboard. | Make refunds in the Razorpay dashboard. The access stops by itself. |
| Payment providers other than Razorpay. | A developer can add one. Refer to [Add a payment provider](../add-payment-provider/). |
| Plans for other periods, for example one week. | Use monthly or yearly plans. Give a different end date by hand. |
| More than one admin account. | Share the admin account carefully, or use one person as the admin. |
| Download of payments or users as a file. | Get all users with the API. Get payment reports in the Razorpay dashboard. |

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
| `cancelled` | A full refund, the admin, or your application stopped the access. |
| `none` | The subscriber has no subscription. |

Refer to [Billing rules](../billing-rules/) for all rules.
