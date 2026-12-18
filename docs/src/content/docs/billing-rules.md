---
title: "Billing rules"
description: "This document tells you how the service calculates prices, access periods, refunds, invoices, and jobs."
---
This document tells you how the service calculates prices, access periods, refunds, invoices, and jobs.

## Prices

- The price of an order always comes from the plan. A client cannot send an amount.
- The service stores each amount as an integer in minor units. For INR, `49900` is ₹499.
- The service keeps the amount in each order. A new plan price does not change old orders.

## Subscribers

- Each subscriber belongs to one app. The same person in two apps is two different subscribers.
- In each app, the `externalId` and the email address are unique. Two subscribers of one app cannot have the same `externalId` or the same email address.
- The service changes the email address to lowercase and removes the spaces at the start and the end.
- A subscriber from the hosted pricing page has no `externalId`. When your application registers a user with the same email address, the service adds the `externalId` to that subscriber.
- If a checkout sends an `externalId`, the service finds the subscriber by the `externalId`. If the email address belongs to a subscriber with a different `externalId`, the checkout fails with `409 conflict`.

## Order status

```text
created ──▶ paid ──▶ refunded
   │          ▲
   ▼          │
 failed ──────┘
```

| Change | Cause |
|---|---|
| `created` to `paid` | Razorpay confirmed the full payment. |
| `created` to `failed` | A payment attempt failed. |
| `failed` to `paid` | The subscriber tried again, and the payment succeeded. |
| `paid` to `refunded` | Razorpay returned the full amount. |

The service ignores all other changes.

If the paid amount or currency is different from the order, the service does not change the order to `paid`. It records the cause on the event.

## Access periods

Each subscriber has a maximum of one subscription in each app.

| Plan interval | Access period |
|---|---|
| `monthly` | One calendar month. |
| `yearly` | Twelve calendar months. |

If the day does not exist in the end month, the period ends on the last day of that month. Examples:

| Payment date | Interval | End of period |
|---|---|---|
| 15 March | monthly | 15 April |
| 31 January | monthly | 28 February (29 February in a leap year) |
| 29 February 2028 | yearly | 28 February 2029 |

### Payment for the same plan

If the subscriber pays for the same plan before the period ends, the service adds the new period to the end of the current period. The subscriber does not lose days.

Example: The period is 1 March to 1 April. The subscriber pays again on 25 March. The new end is 1 May.

### Payment for a different plan

If the subscriber pays for a different plan, a new period starts on the payment date. The service does not calculate a credit for the days that remain on the old plan.

### Payment after the end

If the period ended, or the subscription was cancelled, a new period starts on the payment date.

### Access without a payment

An admin, or the application with its API key, can give access without a payment. The request sets the plan and the end date. A plan that is not for sale is permitted. An archived plan is not permitted.

- If the subscriber has an active period for the same plan, the start date does not change. Only the end date changes.
- In all other conditions, the new period starts now.
- The service sets `source` to `manual`. A later payment sets it to `payment` again.

An admin, or the application, can also cancel a subscription. The access stops immediately. The service does not refund money.

### History

The service records each change of a subscription: activation, renewal, grant, cancellation, and refund. Each record contains the actor (`payment`, `admin`, or `app`), the admin username, the plan, the end date, and the optional note. The dashboard shows the history of each subscriber.

### Subscription status

| Status | Condition |
|---|---|
| `active` | The period has not ended, and nobody cancelled the subscription. |
| `expired` | The period ended. |
| `cancelled` | A full refund of the last payment, an admin, or the application stopped the access. |
| `none` | The subscriber has no subscription. Only the access check returns this value. |

The service calculates `expired` when you read the subscription. No job is necessary.

Renewal is manual. The service does not charge the subscriber automatically at the end of a period.

## Refunds

Make refunds in the Razorpay dashboard. Razorpay then sends `refund.processed` to the service.

| Refund | Order | Subscription | Callback |
|---|---|---|---|
| Full | Changes to `refunded`. | Changes to `cancelled` if the order is the last payment of the subscription. Otherwise, no change. | `payment.refunded` with `isFullRefund: true`, and `subscription.cancelled` if the subscription changed. |
| Partial | Stays `paid`. | Does not change. | `payment.refunded` with `isFullRefund: false`. |

If you refund an older payment of a subscription, the subscription stays active. To stop the access, refund the last payment, or cancel the subscription on the **Subscribers** page.

If an admin gave access after the last payment, a refund of that payment does not cancel the subscription.

Refunded orders are not in the revenue on the dashboard.

## Invoices

After each paid order, the service sends one invoice email to the subscriber.

| Item | Value |
|---|---|
| Recipient | The email address of the subscriber. |
| Subject | `<app name>: invoice INV-<first 8 characters of the order ID>` |
| Item line | `<app name> · <plan name> (<interval>)` and the amount. |
| Business details | The details on the **Invoices** page of the dashboard. |

If SMTP is not configured, the service does not send invoices.

## Jobs

The service does some work after the database transaction, in a job. This makes sure that a slow email server or a slow application does not stop a payment.

| Job | Created when | Work |
|---|---|---|
| `send_invoice_email` | An order changes to `paid`. | Sends the invoice email. |
| `deliver_app_webhook` | A subscription starts, is given, or is cancelled, a payment fails, or a refund occurs. | Sends the callback to the application. |

The service creates the job in the same transaction as the change. Thus, a job is never lost and never created for a change that rolled back.

| Rule | Value |
|---|---|
| Interval between checks for new jobs | 2 seconds |
| Jobs in each check | Maximum 10 |
| Maximum attempts | 8 |
| Wait between attempts | 30 seconds, then 1, 2, 4, 8, 16, and 32 minutes |
| Lock time of one attempt | 5 minutes |

After 8 failed attempts, the job stops. The `jobs` table keeps the job with `failed_at` and `last_error`. Refer to [Operations](../operations/#find-failed-jobs).
