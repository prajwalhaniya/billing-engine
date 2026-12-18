---
title: "Dashboard"
description: "The admin uses the dashboard to manage apps, plans, payments, subscribers, and invoices. Open PUBLIC_URL in a browser to use it."
---
The admin uses the dashboard to manage apps, plans, payments, subscribers, and invoices. Open `PUBLIC_URL` in a browser to use it.

## Pages

| Page | Function |
|---|---|
| **Overview** | The revenue, the number of payments and subscriptions, the revenue of each app, and the last payments. |
| **Apps** | Your apps, their plans, their integration values, and their settings. |
| **Payments** | All orders of all apps. |
| **Subscribers** | The users of each app, their subscription, their payments, and the history of changes. |
| **Invoices** | The business details on the invoice emails. |

## Procedure 1: Sign in

1. Open `PUBLIC_URL`.
2. Type the username and the password.
3. Click **Sign in**.

A session stays valid for 7 days. To sign out, click **Sign out** at the bottom of the sidebar.

After 10 sign-in attempts in 15 minutes from one IP address, the service rejects more attempts for the rest of the 15 minutes.

## Procedure 2: Add an app

1. Click **Apps**.
2. Click **New app**.
3. Type the **App name** and the **Domain** of your application.
4. Optional: type the **Callback URL**. The service sends callbacks to this URL. The URL must start with `http://` or `https://`.
5. Click **Create app**.

The service makes a callback signing secret for each new app. The **Integrate** tab shows it.

## Procedure 3: Add a plan

1. Click **Apps**.
2. Click the card of the app.
3. Click the **Plans** tab.
4. Type the **Plan name**, for example `Pro`.
5. Type the price in major units, for example `499`, `1,499`, or `14.99`.
6. Make sure that the currency is correct, for example `INR`.
7. Select **Monthly** or **Yearly**.
8. In **What's included**, type the features of the plan. Type one feature on each line.
9. Click **Add plan**, or press **Enter**.

The dashboard shows a message under the form if a value is not correct.

| Field | Rule |
|---|---|
| Plan name | 1 to 100 characters. |
| Price | More than 0. Maximum 2 decimal places. You can type `₹` and commas. |
| Currency | A 3-letter currency code. |
| What's included | Maximum 20 lines. Maximum 120 characters on each line. |

## Procedure 4: Change a plan

1. Click the pencil icon of the plan.
2. Change the values.
3. Click the save icon, or press **Enter**.

A new price applies only to new orders. Subscribers who paid keep their current access period.

To stop the sale of a plan for a short time, click the pause icon. The plan disappears from the pricing page and from `GET /v1/plans`. To sell it again, click the play icon.

## Procedure 5: Archive a plan

1. Click the trash icon of the plan.
2. Click **Archive plan**.

Subscribers can no longer buy the plan. Subscribers who paid keep their access until the end of their period. The past payments stay in the reports. You cannot restore an archived plan.

## Procedure 6: Get the integration values

1. Click the card of the app.
2. Click the **Integrate** tab.

The tab shows these items:

| Item | Use |
|---|---|
| Hosted pricing page | The link that you give to subscribers. Refer to [Pricing page](../pricing-page/). |
| API key | Your application uses it to call the `/v1` API. |
| Callback signing secret | Your application uses it to verify callbacks. |
| Razorpay webhook URL | The URL for the Razorpay dashboard. It is the same for all apps. |
| Examples | `curl` examples for the `/v1` API. |

To make an API key, click **Create API key**. The dashboard shows the full key only one time. Copy it and keep it in the secrets of your application.

:::caution
Click **Rotate key** only when you can update your application immediately. The old key stops at once, and your application gets `401` errors until you update it.
:::

## Procedure 7: Change the app settings

1. Click the card of the app.
2. Click the **Settings** tab.
3. Change the **App name**, the **Domain**, or the **Callback URL**.
4. Optional: in **Pricing page**, type a **Headline** and a **Subtitle**.
5. Click **Save changes**.

If the headline is empty, the pricing page shows the app name. If the subtitle is empty, it shows "Choose the plan that fits you."

To stop an app, click **Archive app**, then click **Archive app** again. The pricing page of the app stops. The service revokes the API key of the app. The past payments stay in the reports.

## Procedure 8: Set the invoice details

1. Click **Invoices**.
2. Type your business details, address, and tax information. For GST, type `GSTIN` in the tax name field.
3. Optional: change the footer note.
4. Make sure that the preview is correct.
5. Click **Save settings**.

The same details apply to the invoices of all apps. The invoice shows the app name and the plan name on the item line.

To send invoices, the service needs SMTP settings. Refer to [Configuration](../configuration/#email).

## Payments page

The **Payments** page shows all orders of all apps. The newest order is first. Each page shows 25 orders.

You can filter by app and by status:

| Filter | Shows |
|---|---|
| Paid | Payments that succeeded. |
| Failed | Payment attempts that failed. |
| Refunded | Payments that Razorpay fully refunded. |
| Pending | Orders that the subscriber did not pay. |

The **Payment ID** column shows the Razorpay payment ID. Use it to find the payment in the Razorpay dashboard.

## Subscribers page

The **Subscribers** page shows each subscriber of each app. This includes subscribers who did not pay. Each page shows 25 subscribers.

- To filter by app, select the app in the list.
- To find a subscriber, type part of the email address, the name, or the user ID in the search field.

The **Status** column shows `Active`, `Expired`, `Cancelled`, or `No plan`. The **Plan** column shows `granted` if a person gave the access without a payment.

Click a row to open the subscriber. The panel shows the subscription, the payments, and the history.

### Procedure 9: Give or extend access

1. Open the subscriber.
2. Click **Grant or extend access**.
3. Select the plan. You can select a plan that is not for sale.
4. Select the last day of access.
5. Optional: type a note, for example the reason.
6. Click **Grant access**.

The service does not take a payment. The history shows your username and the note. The app gets the `subscription.granted` callback.

### Procedure 10: Cancel a subscription

1. Open the subscriber.
2. Click **Cancel subscription**.
3. Optional: type the reason.
4. Click **Cancel subscription** in the dialog.

The access stops immediately. The service does not refund money. To refund a payment, use the Razorpay dashboard. The app gets the `subscription.cancelled` callback.

### Procedure 11: Edit a subscriber

1. Open the subscriber.
2. Click **Edit details**.
3. Change the email address, the name, the phone, or the user ID.
4. Click **Save**.

:::caution
Change the user ID only if the app uses a new ID for this person. The app finds the subscriber by this ID. With a wrong ID, the app cannot find the subscription.
:::

## Overview page

| Item | Meaning |
|---|---|
| Revenue, last 30 days | The sum of the paid orders in the last 30 days. |
| Lifetime revenue | The sum of all paid orders. |
| Paid payments | The number of paid orders. |
| Active subscriptions | The number of subscriptions with access now. |
| Subscribers | The number of subscribers in all apps. |
| Revenue by app | The revenue and the number of payments of each app. |
| Recent payments | The last 8 orders of all apps. |

Refunded orders are not in the revenue. If you sell in more than one currency, the dashboard shows one sum for each currency.
