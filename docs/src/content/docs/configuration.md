---
title: "Configuration"
description: "The service reads its configuration from environment variables. start.sh loads them from the .env file in the root directory."
---
The service reads its configuration from environment variables. `start.sh` loads them from the `.env` file in the root directory.

The service examines the configuration at start. If a necessary value is not there or is not correct, the service does not start. The error message gives the names of the variables.

## Environment variables

| Variable | Necessary | Default | Function |
|---|---|---|---|
| `DATABASE_URL` | Yes | None | The PostgreSQL connection string, for example `postgres://billing:secret@localhost:5432/billing`. |
| `PUBLIC_URL` | Yes | None | The address where people reach the service. The service uses it for pricing page links and API links. |
| `SESSION_SECRET` | Yes | None | Signs the dashboard sessions. Minimum 32 characters. |
| `RAZORPAY_KEY_ID` | Yes | None | The Razorpay key ID. |
| `RAZORPAY_KEY_SECRET` | Yes | None | The Razorpay key secret. |
| `RAZORPAY_WEBHOOK_SECRET` | Yes | None | The secret of the Razorpay webhook. |
| `RAZORPAY_CAPTURE_AUTHORIZED` | No | `false` | Set to `true` only if automatic capture is off in Razorpay. |
| `PORT` | No | `3005` | The HTTP port of the service. |
| `TRUST_PROXY` | No | `loopback, linklocal, uniquelocal` | The proxy addresses that the service trusts for the client IP address. |
| `DASHBOARD_DIR` | No | `web/dist` | The directory of the built dashboard. |
| `SMTP_HOST` | No | None | The SMTP server. If it is not set, the service sends no invoice emails. |
| `SMTP_PORT` | No | `587` | The SMTP port. Port `465` uses TLS. |
| `SMTP_USER` | No | None | The SMTP user name. |
| `SMTP_PASSWORD` | No | None | The SMTP password. |
| `MAIL_FROM` | If `SMTP_HOST` is set | None | The sender of the invoice emails, for example `Your Business <billing@example.com>`. |

Only `start.sh` uses this variable:

| Variable | Default | Function |
|---|---|---|
| `DASHBOARD_PORT` | `5173` | The port of the dashboard in development mode. |
| `DOCS_PORT` | `4321` | The port of the documentation in development mode. |

## Example

```bash
PUBLIC_URL=https://pay.example.com
PORT=3005
DATABASE_URL=postgres://billing:secret@localhost:5432/billing
SESSION_SECRET=4f9c0d6e7a1b2c3d4e5f60718293a4b5c6d7e8f90a1b2c3d4e5f60718293a4b5
RAZORPAY_KEY_ID=rzp_live_xxxxxxxx
RAZORPAY_KEY_SECRET=xxxxxxxx
RAZORPAY_WEBHOOK_SECRET=xxxxxxxx
SMTP_HOST=smtp.example.com
SMTP_PORT=587
SMTP_USER=billing@example.com
SMTP_PASSWORD=xxxxxxxx
MAIL_FROM="Your Business <billing@example.com>"
```

## Public URL

`PUBLIC_URL` must be the address that subscribers and your applications use. Do not put a `/` at the end.

The service uses `PUBLIC_URL` for these items:

- The pricing page URL of each app.
- The `statusUrl` in the checkout response.
- The Razorpay webhook URL that the dashboard shows.
- The `Secure` flag of the session cookie. The service sets it when `PUBLIC_URL` starts with `https://`.

## Proxy

If a reverse proxy is in front of the service, the service gets the client IP address from the `X-Forwarded-For` header. The service uses this address for rate limits.

The default `TRUST_PROXY` value trusts proxies on the same computer and on private networks. If your proxy has a public address, set `TRUST_PROXY` to that address.

## Email

The service sends an invoice to the subscriber after each payment. To send invoices, do these steps:

1. Set `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD`, and `MAIL_FROM`.
2. Restart the service.
3. Make sure that the log contains `"emailEnabled":true`.
4. In the dashboard, set the invoice details. Refer to [Dashboard](../dashboard/#procedure-8-set-the-invoice-details).

If `SMTP_HOST` is not set, the service does not send invoices. All other functions continue to operate. The log contains `invoice email skipped` for each payment.

## Razorpay capture

Razorpay usually captures payments automatically. Keep `RAZORPAY_CAPTURE_AUTHORIZED` at `false` if automatic capture is on in the Razorpay dashboard.

Set it to `true` only if automatic capture is off. Then the service captures each payment when it gets the `payment.authorized` event.

:::caution
Do not set `RAZORPAY_CAPTURE_AUTHORIZED` to `true` when automatic capture is on. Razorpay rejects the second capture, and the event fails.
:::
