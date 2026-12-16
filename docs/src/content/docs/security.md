---
title: "Security"
description: "This document tells you how the service protects data and money, and how to change secrets."
---
This document tells you how the service protects data and money, and how to change secrets.

## Secrets

| Secret | Where | Function |
|---|---|---|
| `SESSION_SECRET` | `.env` | Signs the dashboard sessions. |
| `RAZORPAY_KEY_SECRET` | `.env` | Gives access to your Razorpay account. |
| `RAZORPAY_WEBHOOK_SECRET` | `.env` and Razorpay | Proves that a payment event comes from Razorpay. |
| `DATABASE_URL` password | `.env` | Gives access to all data. |
| App API key (`sk_…`) | Your application | Gives access to the `/v1` API of one app. |
| Callback signing secret (`whsec_…`) | Your application | Proves that a callback comes from the service. |

:::caution
Do not put secrets in source control, in a build, in browser code, or in a mobile app. Other persons can read them there.
:::

## Protections

| Area | Protection |
|---|---|
| Admin password | The service stores a salted scrypt hash. It never stores the password. |
| Admin sign-in | Maximum 10 sign-in attempts in 15 minutes from one IP address. The error message does not tell if the username or the password was wrong. |
| Dashboard session | A signed token in the `billing_session` cookie. The cookie is `HttpOnly` and `SameSite=Lax`. It is `Secure` when `PUBLIC_URL` uses HTTPS. A session stays valid for 7 days. |
| First admin | Only one setup is possible. After the first admin exists, the setup request gives `409`. |
| App API keys | The service stores only a SHA-256 hash. The dashboard shows the full key one time. |
| App isolation | An API key can read only the data of its own app. |
| Prices | The price comes from the plan. A client cannot set the amount. |
| Razorpay events | The service verifies the HMAC-SHA256 signature of each event with a timing-safe comparison. |
| Amount check | If the paid amount is different from the order, the service gives no access. |
| Callbacks | Each callback has an HMAC-SHA256 signature with a time. A receiver can reject old callbacks. |
| Pricing page | The service escapes all text. Text from plans and apps cannot add HTML or scripts. |
| Checkout abuse | Maximum 20 checkouts in each minute from one IP address on the pricing page. |
| Browser headers | All responses have `X-Content-Type-Options: nosniff` and `Referrer-Policy: same-origin`. Other sites cannot show the dashboard in a frame. |

## Stored personal data

| Table | Personal data |
|---|---|
| `hub_customers` | Email address, name, phone number, and external ID. |
| `billing_orders` | Email address and name of the customer. |
| `billing_events` | The full Razorpay event. It can contain the email address, the phone number, and payment method details. |

The service does not store card numbers. Razorpay processes all card data.

:::caution
Protect the database and its backups. They contain personal data of your customers.
:::

## Procedure 1: Rotate the Razorpay key

1. In the Razorpay dashboard, go to **Account & Settings > API Keys**.
2. Regenerate the key.
3. Write the new key ID and key secret in `.env`.
4. Restart the service.
5. Start a test checkout to make sure that the new key operates.

## Procedure 2: Rotate the Razorpay webhook secret

1. Make a new secret:

    ```bash
    openssl rand -hex 32
    ```

2. In the Razorpay dashboard, edit the webhook and set the new secret.
3. Write the same secret in `RAZORPAY_WEBHOOK_SECRET` in `.env`.
4. Restart the service immediately.

Between step 2 and step 4, the service rejects events with `400`. Razorpay sends them again later.

## Procedure 3: Rotate the session secret

1. Make a new secret:

    ```bash
    openssl rand -hex 32
    ```

2. Write it in `SESSION_SECRET` in `.env`.
3. Restart the service.

All admins must sign in again.

## Procedure 4: Rotate an app API key

:::caution
Do this procedure only when you can update the application immediately. The old key stops at once.
:::

1. In the dashboard, open the app.
2. Click the **Integrate** tab.
3. Click **Rotate key**.
4. Copy the new key.
5. Write the new key in the secrets of your application.
6. Restart your application.

## Procedure 5: Rotate a callback signing secret

The dashboard cannot change a callback signing secret now. Use the database:

1. Make a new secret:

    ```bash
    echo "whsec_$(openssl rand -hex 24)"
    ```

2. Write the new secret in your application, together with the old secret. Accept a callback if one of the two secrets verifies it.
3. Change the secret in the database:

    ```sql
    UPDATE hub_apps SET webhook_secret = '<new secret>' WHERE id = '<app id>';
    ```

4. When the callbacks verify with the new secret, remove the old secret from your application.

## Procedure 6: Respond to a leaked secret

1. Find which secrets were in the leaked file, build, or message.
2. Rotate each of these secrets. Use Procedures 1 to 5.
3. If the database password leaked, change it in PostgreSQL and in `DATABASE_URL`.
4. Restart the service.
5. In the Razorpay dashboard, examine the payments and refunds of the period of the leak.
6. Remove the secret from source control history, or make a new repository without it.
