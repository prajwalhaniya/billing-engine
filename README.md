# billing-engine

**One billing backend for all of your software.**

billing-engine is an open-source subscription and payment service. You operate it on your own server as a separate service. Your applications connect to it through an HTTP API. You see all payments and subscribers of all applications in one dashboard.

## Why billing-engine

When you make more than one product, you must add payments to each product again. Each product needs a checkout, a webhook handler, invoices, and a list of paid subscribers. billing-engine does this work one time. Your applications only call its API.

## Features

| Feature | Description |
|---|---|
| One dashboard for all products | See the revenue, the payments, and the subscribers of all of your applications in one place. |
| Integration from any language | Share a hosted pricing page. Or use the HTTP API from any programming language. |
| Your money and your data | Payments go directly to your own Razorpay account. All other data stays in your own PostgreSQL database. |
| Pricing pages | Each application gets a hosted pricing page. Each plan shows its price and a checklist of its features. |
| Reliable events | billing-engine verifies each payment webhook and ignores duplicate events. It sends signed events to your applications and tries again if a delivery fails. |
| Automatic invoices | Each subscriber gets an invoice by email, with your business details and GST number. |
| Simple operation | billing-engine is one Node.js process and one PostgreSQL database. It needs no other services. |

## Architecture

```text
 Your applications                    billing-engine service                 External
┌──────────────────┐   HTTP API    ┌────────────────────────────────┐
│ App A (server)   │──────────────▶│ /v1        public API          │
│ App B (server)   │  API key per  │ /pay       pricing pages       │──────▶ Razorpay
│ App C (server)   │  application  │ /webhooks  Razorpay events     │◀────── (payments)
└──────────────────┘               │ /          admin dashboard     │
         ▲                         │ worker     emails, callbacks   │──────▶ SMTP server
         │  signed callback events └───────────────┬────────────────┘        (invoices)
         └─────────────────────────────────────────┤
                                                   ▼
                                             PostgreSQL
```

## How it works

1. You start billing-engine on your server and connect your Razorpay account one time.
2. In the dashboard, you add each of your applications as an app. Each app gets its own plans, API key, callback URL, and pricing page.
3. A subscriber pays on the pricing page, or in your application through the API.
4. Razorpay sends the payment event to billing-engine.
5. billing-engine gives access to the subscriber, sends the invoice, and sends a signed event to your application.
6. Your application asks billing-engine if a subscriber has access.

## Requirements

- Node.js 20 or higher
- Yarn 1
- PostgreSQL 13 or higher
- A Razorpay account
- Optional: an SMTP server for invoice emails

## Install and start

1. Get the source code, and go to its directory.
2. Create an empty PostgreSQL database:

    ```bash
    createdb billing
    ```

3. Copy the example configuration:

    ```bash
    cp .env.example .env
    ```

4. Set the values in `.env`. Refer to [Configuration](#configuration).
5. Start the service:

    ```bash
    ./start.sh prod
    ```

6. Open `PUBLIC_URL` in a browser.
7. Create the admin account.

The `prod` mode builds the backend and the dashboard. Then it starts one server. The service applies the database migrations at each start.

CAUTION: Use HTTPS for `PUBLIC_URL` in production. With HTTP, other persons can read the session cookie and the payment data.

To keep the service on after a restart of the server, use a process manager, for example systemd or PM2. Use `./start.sh prod` as the start command.

### Development mode

1. Run the script without a mode:

    ```bash
    ./start.sh
    ```

2. Open the dashboard and the documentation:

| Process | Address | Port variable | Default port |
|---|---|---|---|
| Backend | `http://localhost:3005` | `PORT` in `.env` | `3005` |
| Dashboard | `http://127.0.0.1:5173` | `DASHBOARD_PORT` | `5173` |
| Documentation | `http://127.0.0.1:4321/billing-engine/` | `DOCS_PORT` | `4321` |

3. To stop all processes, press **Ctrl+C**.

In development mode, the backend restarts after each change in `src/`, and the dashboard and the documentation reload automatically. If a port is not free, the script stops and gives the variable to set, for example `DOCS_PORT=4421 ./start.sh`.

The documentation needs Node.js 22.23.4 or higher. If your current Node.js is older, the script uses the version in `docs/.nvmrc` through nvm.

## Configuration

| Variable | Necessary | Function |
|---|---|---|
| `DATABASE_URL` | Yes | The PostgreSQL connection string. |
| `PUBLIC_URL` | Yes | The address of the service, for example `https://pay.example.com`. |
| `SESSION_SECRET` | Yes | Signs the dashboard sessions. Minimum 32 characters. Make one with `openssl rand -hex 32`. |
| `RAZORPAY_KEY_ID` | Yes | The Razorpay key ID. |
| `RAZORPAY_KEY_SECRET` | Yes | The Razorpay key secret. |
| `RAZORPAY_WEBHOOK_SECRET` | Yes | The Razorpay webhook secret. |
| `PORT` | No | The HTTP port. The default is `3005`. |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD`, `MAIL_FROM` | No | The SMTP server for invoice emails. Without them, the service sends no invoices. |

If a necessary value is not correct, the service does not start. The error message gives the names of the variables.

Refer to [Configuration](https://prajwalhaniya.github.io/billing-engine/configuration/) for all variables.

## Connect Razorpay

1. In the Razorpay dashboard, go to **Account & Settings > Webhooks**.
2. Add a webhook with the URL `<PUBLIC_URL>/webhooks/razorpay`.
3. Use the value of `RAZORPAY_WEBHOOK_SECRET` as the secret.
4. Select these events: `payment.authorized`, `payment.captured`, `payment.failed`, `order.paid`, and `refund.processed`.

One Razorpay webhook serves all of your applications.

## Connect your application

1. In the dashboard, click **Apps** > **New app**.
2. Add one or more plans. For each plan, type the features that the subscriber gets.
3. In the **Integrate** tab, click **Create API key**. Keep the key in the secrets of your application server.
4. Optional: in the **Settings** tab, set the callback URL of your application.
5. Sell with the hosted pricing page, or with the API.
6. Check access with the API before you give paid features.

CAUTION: Use the API key only on your application server. Do not put it in browser code or in a mobile app.

For the full procedure with examples in `curl`, Node.js, and Python, refer to [Integrate your application](https://prajwalhaniya.github.io/billing-engine/integrate-your-application/).

### Public API

All requests need the header `Authorization: Bearer <app API key>`. An API key can read only the data of its own app.

| Method | Path | Function |
|---|---|---|
| `GET` | `/v1/plans` | Lists the plans that the app sells now, with their prices and features. |
| `POST` | `/v1/checkout` | Starts a payment. Body: `{ planId, subscriber: { email, name?, phone?, externalId? } }`. Returns the parameters for the Razorpay widget. |
| `GET` | `/v1/orders/<orderId>` | Returns the status of one order: `created`, `paid`, `failed`, or `refunded`. |
| `PUT` | `/v1/subscribers/<user id>` | Creates or changes a subscriber. Body: `{ email, name?, phone? }`. Call it when a user signs up. |
| `GET` | `/v1/subscribers` | Lists all subscribers with their subscription, 25 per page by default (`limit` up to 100). Send `nextCursor` as `cursor` for the next page. Filter with `?email=` or `?phone=`. |
| `GET` | `/v1/subscribers/<user id>/subscription` | The access check. Returns `status` (`active`, `expired`, `cancelled`, or `none`), the plan, its features, and the end date. |
| `POST` | `/v1/subscribers/<user id>/subscription` | Gives access without a payment. Body: `{ planId, endsAt, note? }`. |
| `POST` | `/v1/subscribers/<user id>/subscription/cancel` | Stops the access now. Does not refund money. |
| `GET` | `/v1/subscription?email=<address>` | The access check by email address. You can also send `?externalId=<user id>`. Returns `null` if the subscriber has no subscription. |

Example access check:

```bash
curl "<PUBLIC_URL>/v1/subscribers/user_42/subscription" \
    -H "Authorization: Bearer $BILLING_API_KEY"
```

```json
{
    "subscription": {
        "status": "active",
        "planId": "46344643-1d76-4c1f-af72-4bd95bd07cd8",
        "planName": "Pro",
        "features": ["Unlimited links", "Custom domain"],
        "currentPeriodStart": "2026-12-17T10:30:00.000Z",
        "currentPeriodEnd": "2027-01-17T10:30:00.000Z",
        "source": "payment",
        "cancelledAt": null
    }
}
```

Each error has an HTTP status code and this body: `{ "error": { "code": "...", "message": "..." } }`.

### Callback events

If an app has a callback URL, the service sends these events to it:

| Event | Time |
|---|---|
| `subscription.activated` | A payment succeeded. The subscriber has access now. |
| `payment.failed` | A payment attempt failed. |
| `payment.refunded` | Razorpay processed a refund. |

Each event has an `x-billing-signature` header. Verify it with the signing secret from the **Integrate** tab before you use the event. If your server does not send a `2xx` status, the service sends the event again, a maximum of 8 times in approximately 64 minutes.

## Service endpoints

| Path | User | Function |
|---|---|---|
| `/` | Admin | The dashboard: apps, plans, payments, subscribers, and invoice settings. |
| `/dashboard/api` | Dashboard | The API of the dashboard. A session cookie gives access. |
| `/v1` | Your application servers | The public API. An app API key gives access. |
| `/pay/<app id>` | Subscribers | The hosted pricing page of an app. |
| `/webhooks/razorpay` | Razorpay | Payment events. |
| `/health` | Monitors | Returns `{ "status": "ok" }`. |

## Payment rules

| Subject | Rule |
|---|---|
| Price | The price always comes from the plan. A client cannot set the amount. |
| Signatures | The service verifies each Razorpay webhook with HMAC-SHA256 and a timing-safe comparison. |
| Duplicate events | The service stores each event one time. If an event arrives again, the service does not apply it again. |
| Amount check | If the paid amount is different from the order amount, the service does not give access. It records the cause. |
| Access period | A monthly plan gives one calendar month. A yearly plan gives twelve calendar months. A new payment for the same plan adds a period to the end of the current period. |
| Refunds | A full refund cancels the subscription. A partial refund does not change it. |

## Current limits

- The service does not process payments itself. Razorpay processes the payments.
- Renewal is manual. The subscriber pays again for each new period. Automatic renewal is not available yet.
- Razorpay is the only payment provider now. Other providers can connect through the provider adapter interface. Refer to [Add a payment provider](https://prajwalhaniya.github.io/billing-engine/add-payment-provider/).

## Source structure

| Location | Content |
|---|---|
| `src/core/` | The service: configuration, HTTP routers, apps, plans, subscribers, subscriptions, invoices, reports, and the job worker. |
| `src/core/main.ts` | The start point of the service. |
| `src/domain/` | The payment rules. This part does not know the payment provider. |
| `src/providers/` | The payment provider adapters. Only `src/providers/razorpay/` knows Razorpay. |
| `src/data-access/` | The TypeORM entities, the repository, and the SQL schema for orders and events. |
| `web/` | The dashboard (React and Vite). |
| `docs/` | The documentation website (Astro Starlight). The pages are in `docs/src/content/docs/`. |
| `start.sh` | Starts the service in development or production mode. |

## Development

1. Install the dependencies:

    ```bash
    yarn install
    ```

2. Start the backend, the dashboard, and the documentation:

    ```bash
    ./start.sh
    ```

3. Do a type check:

    ```bash
    yarn typecheck
    ```

4. Run the tests. The end-to-end tests need a PostgreSQL database where they can create databases:

    ```bash
    TEST_DATABASE_URL=postgres://localhost/postgres yarn test
    ```

    If you do not set `TEST_DATABASE_URL`, the end-to-end tests are skipped.

## Documentation

| Document | Content |
|---|---|
| [Overview](https://prajwalhaniya.github.io/billing-engine/overview/) | The parts of the service, the terms, and the payment flow. |
| [Installation](https://prajwalhaniya.github.io/billing-engine/installation/) | Install, start, update, and stop the service. |
| [Configuration](https://prajwalhaniya.github.io/billing-engine/configuration/) | All environment variables, HTTPS, and email. |
| [Razorpay](https://prajwalhaniya.github.io/billing-engine/razorpay/) | Connect Razorpay, and how the service processes payment events. |
| [Dashboard](https://prajwalhaniya.github.io/billing-engine/dashboard/) | Use the dashboard: apps, plans, payments, subscribers, and invoices. |
| [Pricing page](https://prajwalhaniya.github.io/billing-engine/pricing-page/) | The hosted pricing page of each app. |
| [Integrate your application](https://prajwalhaniya.github.io/billing-engine/integrate-your-application/) | Connect your application: checkout, access checks, and callback events. |
| [API reference](https://prajwalhaniya.github.io/billing-engine/api/) | One page for each request, with examples, fields, and errors. Also the callback events and the error codes. |
| [Billing rules](https://prajwalhaniya.github.io/billing-engine/billing-rules/) | Order status, access periods, refunds, invoices, and jobs. |
| [Security](https://prajwalhaniya.github.io/billing-engine/security/) | Secrets, keys, signatures, and the rotation of secrets. |
| [Operations](https://prajwalhaniya.github.io/billing-engine/operations/) | Logs, backups, failed jobs, and troubleshooting. |
| [Add a payment provider](https://prajwalhaniya.github.io/billing-engine/add-payment-provider/) | Add a new payment provider. |
| [Development](https://prajwalhaniya.github.io/billing-engine/development/) | Source structure, tests, and builds. |
| [Library mode](https://prajwalhaniya.github.io/billing-engine/library-mode/) | Use billing-engine inside one Express application. |

All documents use ASD-STE100 Simplified Technical English.

Read the documentation on the website: <https://prajwalhaniya.github.io/billing-engine/>. The sources are in [`docs/`](docs/README.md).

## Library mode

billing-engine can also operate inside one Express application, without the separate service. Use this mode only if you have one application and do not need the dashboard. Refer to [Library mode](https://prajwalhaniya.github.io/billing-engine/library-mode/).
