# Self-hosted hub

The hub is a payment service that you operate on your own server. One hub gives payments to all of your applications. You see all payments and customers in one dashboard.

The money goes directly to your own Razorpay account. The hub does not hold money for other persons.

## Parts

| Part | Path | Function |
|---|---|---|
| Dashboard | `/` | You manage apps, plans, payments, customers, and invoices. |
| Dashboard API | `/dashboard/api` | The dashboard uses this API. A session cookie gives access. |
| Public API | `/v1` | Your applications use this API. An app API key gives access. |
| Pricing pages | `/pay/<app id>` | Customers select a plan and pay. |
| Razorpay webhook | `/webhooks/razorpay` | Razorpay sends payment events here. |
| Job worker | Not applicable | Sends invoice emails and events to your applications. |

The hub is one Node.js process and one PostgreSQL database. The hub does not need Redis.

## Terms

| Term | Meaning |
|---|---|
| Admin | The person who operates the hub. |
| App | One of your applications. Each app has its own plans, API key, callback URL, and pricing page. |
| Plan | A product that a customer can buy for one month or one year. |
| Customer | A person who paid for an app. The hub identifies a customer by the email address and the app. |
| Subscription | The access period that a customer has for an app. |
| Callback URL | A URL in your application. The hub sends events to this URL. |
| Job | A task that the worker does after a payment. For example, the worker sends an invoice email. |

## Procedure 1: Start the hub

1. Install Node.js 20 or higher, Yarn 1, and PostgreSQL 13 or higher on the server.
2. Create an empty database:

    ```bash
    createdb billing
    ```

3. Get the source code:

    ```bash
    git clone <repository URL> billing-hub
    cd billing-hub
    ```

4. Copy the example configuration:

    ```bash
    cp .env.example .env
    ```

5. Set `DATABASE_URL` to the connection string of the database from step 2.
6. Make a session secret:

    ```bash
    openssl rand -hex 32
    ```

7. Write the result in `SESSION_SECRET` in `.env`.
8. Set `PUBLIC_URL` to the HTTPS address of the hub, for example `https://pay.example.com`.
9. Set the three `RAZORPAY_*` variables. Get the values from the Razorpay dashboard.
10. Start the hub:

    ```bash
    ./start.sh prod
    ```

11. Open `PUBLIC_URL` in a browser.
12. Create the admin account.

CAUTION: Use HTTPS for `PUBLIC_URL`. With HTTP, other persons can read the session cookie and the payment data.

The `prod` mode builds the backend and the dashboard. Then it starts one server. This server also sends the dashboard to the browser.

The hub applies the database migrations at each start. You do not run SQL manually.

To keep the hub on after a restart of the server, use a process manager, for example systemd or PM2. Use `./start.sh prod` as the start command.

## Procedure 2: Start the hub for development

1. Do steps 1 to 9 of Procedure 1. For development, you can set `PUBLIC_URL` to `http://localhost:3005`.
2. Start the backend and the dashboard:

    ```bash
    ./start.sh
    ```

3. Open `http://127.0.0.1:5173`.
4. To stop both, press **Ctrl+C**.

In development mode, the backend restarts automatically after you change a file in `src/`. The dashboard also reloads automatically.

If another program uses port 5173, the script stops and shows `Port 5173 is already in use`. To use a different port, set `DASHBOARD_PORT`:

```bash
DASHBOARD_PORT=5273 ./start.sh
```

## Procedure 3: Connect Razorpay

1. Sign in to the Razorpay dashboard.
2. Go to **Account & Settings > Webhooks**.
3. Add a webhook with the URL `<PUBLIC_URL>/webhooks/razorpay`.
4. Use the value of `RAZORPAY_WEBHOOK_SECRET` as the secret.
5. Select these events: `payment.authorized`, `payment.captured`, `payment.failed`, `order.paid`, and `refund.processed`.

One Razorpay webhook serves all of your apps.

## Procedure 4: Add an app

1. In the dashboard, click **Apps**.
2. Click **New app**.
3. Type the name and the domain of your application.
4. Optional: type the callback URL.
5. Click **Create app**.
6. In the **Plans** tab, add a plan. Type the price in rupees, for example `499` or `1,499`.
7. In **What's included**, type the features of the plan. Type one feature on each line.
8. In the **Integrate** tab, click **Create API key**.
9. Copy the key and keep it in the secrets of your application.

CAUTION: Do not put the API key in frontend code. Other persons can use the key to read your customer data.

The API key shows only one time. If you lose the key, click **Rotate key**. The old key stops immediately.

## Procedure 5: Sell with the pricing page

1. In the **Settings** tab of the app, type a headline and a subtitle for the pricing page. If you do not type them, the page shows the app name and "Choose the plan that fits you."
2. Click **Save changes**.
3. In the **Integrate** tab, copy the pricing page URL.
4. Put the URL in your application, for example on an "Upgrade" button.

Each plan shows as a card. The card shows the name, the price, and the features as a checklist. If a plan has no features, the card shows the access period.

The customer types the name and the email address on the pricing page. Then the customer pays with Razorpay.

## Procedure 6: Sell from your own interface

1. In your server code, start a checkout:

    ```bash
    curl -X POST <PUBLIC_URL>/v1/checkout \
        -H "Authorization: Bearer $BILLING_API_KEY" \
        -H "Content-Type: application/json" \
        -d '{"planId": "<plan id>", "customer": {"email": "asha@example.com", "externalId": "<your user id>"}}'
    ```

2. Send `checkoutParams` from the response to your frontend.
3. Open the Razorpay widget with `checkoutParams`.
4. Read the order status with `GET /v1/orders/<orderId>` until the status is `paid`.

Use `externalId` for the user ID in your application. Then you can find the customer with this ID later.

## Procedure 7: Find if a user has access

1. Send this request from your server:

    ```bash
    curl "<PUBLIC_URL>/v1/subscription?externalId=<your user id>" \
        -H "Authorization: Bearer $BILLING_API_KEY"
    ```

2. Read `subscription.status` in the response:

    | Status | Meaning |
    |---|---|
    | `active` | The customer has access now. |
    | `expired` | The access period ended. |
    | `cancelled` | The payment was fully refunded. |
    | `null` subscription | The customer never paid for this app. |

You can also use `?email=<address>` instead of `?externalId=`.

## Public API reference

For the full integration procedure, refer to [13-integrate-your-application.md](13-integrate-your-application.md).

All requests need the header `Authorization: Bearer <app API key>`.

| Method | Path | Function |
|---|---|---|
| `GET` | `/v1/plans` | Lists the plans that the app sells now, with their features. |
| `POST` | `/v1/checkout` | Starts a payment. Body: `{ planId, customer: { email, name?, phone?, externalId? } }`. |
| `GET` | `/v1/orders/<orderId>` | Returns the status of one order of this app. |
| `GET` | `/v1/subscription?externalId=` or `?email=` | Returns the subscription of one customer of this app. |

An app API key can read only the data of its own app.

## Access periods

- A monthly plan gives access for one calendar month. A yearly plan gives access for twelve calendar months.
- If the date does not exist in the next month, the period ends on the last day of that month. For example, a period that starts on 31 January ends on 28 February.
- If a customer pays again for the same plan before the period ends, the hub adds the new period to the end of the current period.
- If a customer pays for a different plan, a new period starts on the payment date.
- A full refund cancels the subscription. A partial refund does not change the subscription.

## Callback events

If an app has a callback URL, the hub sends these events to it with an HTTP `POST`:

| Event | Time |
|---|---|
| `subscription.activated` | A payment succeeded. The data contains the customer, the plan, and the new period. |
| `payment.failed` | A payment attempt failed. |
| `payment.refunded` | Razorpay processed a refund. |

### Procedure 8: Verify a callback event

CAUTION: Verify each callback before you use it. Other persons can send false events to your callback URL.

1. Copy the callback signing secret from the **Integrate** tab.
2. Read the raw request body and the `x-billing-signature` header.
3. Call `verifyAppWebhook`:

    ```ts
    import { verifyAppWebhook } from "billing-engine";

    const isGenuine = verifyAppWebhook({
        rawBody,
        signatureHeader: request.headers["x-billing-signature"],
        secret: process.env.BILLING_WEBHOOK_SECRET,
    });
    ```

4. If `isGenuine` is `false`, send status `400` and stop.
5. Send status `2xx` quickly.

The signature is valid for five minutes. This stops the replay of old events.

If your callback URL does not send a `2xx` status, the hub sends the event again later. The hub tries a maximum of eight times in approximately 64 minutes. The time between attempts increases from 30 seconds to 32 minutes.

## Invoice emails

1. Set `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD`, and `MAIL_FROM` in `.env`.
2. Restart the hub.
3. In the dashboard, click **Invoices**.
4. Type your business details and tax number.
5. Click **Save settings**.

After each payment, the hub sends an invoice to the email address of the customer. If SMTP is not set, the hub does not send invoices. All other functions continue to operate.

## Configuration reference

| Variable | Necessary | Default | Function |
|---|---|---|---|
| `PUBLIC_URL` | Yes | None | The address of the hub. |
| `DATABASE_URL` | Yes | None | The PostgreSQL connection string. |
| `SESSION_SECRET` | Yes | None | Signs the dashboard sessions. Minimum 32 characters. |
| `RAZORPAY_KEY_ID` | Yes | None | The Razorpay key ID. |
| `RAZORPAY_KEY_SECRET` | Yes | None | The Razorpay key secret. |
| `RAZORPAY_WEBHOOK_SECRET` | Yes | None | The Razorpay webhook secret. |
| `RAZORPAY_CAPTURE_AUTHORIZED` | No | `false` | Set to `true` only if automatic capture is off in Razorpay. |
| `PORT` | No | `3005` | The HTTP port. |
| `TRUST_PROXY` | No | `loopback, linklocal, uniquelocal` | The proxies that the hub trusts for the client IP address. |
| `DASHBOARD_DIR` | No | `web/dist` | The directory of the built dashboard. |
| `SMTP_HOST` | No | None | The SMTP server. If it is not set, invoice emails are off. |
| `SMTP_PORT` | No | `587` | The SMTP port. Port `465` uses TLS. |
| `SMTP_USER`, `SMTP_PASSWORD` | No | None | The SMTP credentials. |
| `MAIL_FROM` | If `SMTP_HOST` is set | None | The sender of the invoice emails. |

If a necessary variable is not correct, the hub stops at start. The error message gives the names of the variables.

## Development

To start the backend and the dashboard together, refer to Procedure 2.

To run the end-to-end tests, set `TEST_DATABASE_URL` to a PostgreSQL database where you can create databases:

```bash
TEST_DATABASE_URL=postgres://localhost/postgres yarn test
```
