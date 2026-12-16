---
title: "Billing rules"
description: "This document tells you how the service calculates prices, access periods, refunds, invoices, and jobs."
---
This document tells you how the service calculates prices, access periods, refunds, invoices, and jobs.

## Prices

- The price of an order always comes from the plan. A client cannot send an amount.
- The service stores each amount as an integer in minor units. For INR, `49900` is ₹499.
- The service keeps the amount in each order. A new plan price does not change old orders.

## Customers

- In each app, the service identifies a customer by the email address.
- The service changes the email address to lowercase and removes the spaces at the start and the end.
- The same email address in two apps gives two different customers.
- If a checkout sends an `externalId`, the service stores it on the customer. A later checkout with a different `externalId` replaces it.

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
| `failed` to `paid` | The customer tried again, and the payment succeeded. |
| `paid` to `refunded` | Razorpay returned the full amount. |

The service ignores all other changes.

If the paid amount or currency is different from the order, the service does not change the order to `paid`. It records the cause on the event.

## Access periods

Each customer has a maximum of one subscription in each app.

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

If the customer pays for the same plan before the period ends, the service adds the new period to the end of the current period. The customer does not lose days.

Example: The period is 1 March to 1 April. The customer pays again on 25 March. The new end is 1 May.

### Payment for a different plan

If the customer pays for a different plan, a new period starts on the payment date. The service does not calculate a credit for the days that remain on the old plan.

### Payment after the end

If the period ended, or the subscription was cancelled, a new period starts on the payment date.

### Subscription status

| Status | Condition |
|---|---|
| `active` | The period has not ended, and no full refund occurred. |
| `expired` | The period ended. |
| `cancelled` | A full refund occurred for the last payment of the subscription. |

The service calculates `expired` when you read the subscription. No job is necessary.

Renewal is manual. The service does not charge the customer automatically at the end of a period.

## Refunds

Make refunds in the Razorpay dashboard. Razorpay then sends `refund.processed` to the service.

| Refund | Order | Subscription | Callback |
|---|---|---|---|
| Full | Changes to `refunded`. | Changes to `cancelled` if the order is the last payment of the subscription. Otherwise, no change. | `payment.refunded` with `isFullRefund: true`. |
| Partial | Stays `paid`. | Does not change. | `payment.refunded` with `isFullRefund: false`. |

If you refund an older payment of a subscription, the subscription stays active. To stop the access, refund the last payment.

Refunded orders are not in the revenue on the dashboard.

## Invoices

After each paid order, the service sends one invoice email to the customer.

| Item | Value |
|---|---|
| Recipient | The email address of the customer. |
| Subject | `<app name>: invoice INV-<first 8 characters of the order ID>` |
| Item line | `<app name> · <plan name> (<interval>)` and the amount. |
| Business details | The details on the **Invoices** page of the dashboard. |

If SMTP is not configured, the service does not send invoices.

## Jobs

The service does some work after the database transaction, in a job. This makes sure that a slow email server or a slow application does not stop a payment.

| Job | Created when | Work |
|---|---|---|
| `send_invoice_email` | An order changes to `paid`. | Sends the invoice email. |
| `deliver_app_webhook` | A subscription starts, a payment fails, or a refund occurs. | Sends the callback to the application. |

The service creates the job in the same transaction as the change. Thus, a job is never lost and never created for a change that rolled back.

| Rule | Value |
|---|---|
| Interval between checks for new jobs | 2 seconds |
| Jobs in each check | Maximum 10 |
| Maximum attempts | 8 |
| Wait between attempts | 30 seconds, then 1, 2, 4, 8, 16, and 32 minutes |
| Lock time of one attempt | 5 minutes |

After 8 failed attempts, the job stops. The `hub_jobs` table keeps the job with `failed_at` and `last_error`. Refer to [Operations](../operations/#find-failed-jobs).
