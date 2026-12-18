---
title: "Pricing page"
description: "Each app has a hosted pricing page. Subscribers use it to select a plan and pay. You do not write code to use it."
---
Each app has a hosted pricing page. Subscribers use it to select a plan and pay. You do not write code to use it.

## Address

```text
<PUBLIC_URL>/pay/<app id>
```

The **Integrate** tab of the app shows the full address.

## Content

The page shows these items:

| Item | Source |
|---|---|
| Headline | The **Headline** in the app settings. If it is empty, the app name. |
| Subtitle | The **Subtitle** in the app settings. If it is empty, "Choose the plan that fits you." |
| One card for each plan | The plans that are for sale. The cheapest plan is first. |
| Plan name, price, and period | The plan. The price shows decimals only when they are necessary, for example `₹499` or `₹14.99`. |
| Features | The **What's included** lines of the plan, as a checklist. If a plan has no features, the card shows the access period. |

The page does not show paused or archived plans. If the app is archived, the page shows "This page does not exist".

The page shows all text as plain text. HTML in a plan name or a feature does not change the page.

## Procedure 1: Change the content

1. To change the headline or the subtitle, use the app settings. Refer to [Dashboard](../dashboard/#procedure-7-change-the-app-settings).
2. To change the cards, change the plans. Refer to [Dashboard](../dashboard/#procedure-4-change-a-plan).
3. Open the page again to see the changes.

## Procedure 2: Give the page to subscribers

1. Copy the address from the **Integrate** tab.
2. Put the address in your application, for example on an **Upgrade** button.
3. Tell your users to type the same email address that they use in your application.

## Subscriber procedure

The subscriber does these steps:

1. The subscriber clicks the button of a plan.
2. The subscriber types the name, the email address, and optionally the phone number.
3. The subscriber clicks **Continue to payment**.
4. The Razorpay widget opens, and the subscriber pays.
5. The page shows "Confirming your payment…".
6. When the service gets the Razorpay event, the page shows "Payment received".

If the payment fails, the page shows the reason. The subscriber can try again.

## Limits

- The page cannot send the user ID of your application. The service identifies the subscriber by the email address only. Your application must find the subscriber by email address. Refer to [Integrate your application](../integrate-your-application/#identify-your-users).
- The page does not send the subscriber back to your application after the payment. Use callbacks or the access check to update your application.
- One IP address can start a maximum of 20 checkouts in each minute.
- The page uses the Razorpay widget. It operates only with the Razorpay provider.
