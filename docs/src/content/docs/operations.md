---
title: "Operations"
description: "This document tells you how to monitor the service, make backups, find problems, and correct them."
---
This document tells you how to monitor the service, make backups, find problems, and correct them.

## Logs

The service writes one JSON line for each log message to the standard output. With systemd, read the log with this command:

```bash
journalctl -u billing-engine -f
```

Important messages:

| Message | Level | Meaning |
|---|---|---|
| `database ready` | info | The service connected to the database. `appliedMigrations` gives the new migrations. |
| `billing server listening` | info | The service accepts requests. `emailEnabled` shows if SMTP is set. |
| `billing order created` | info | A checkout started. |
| `billing order paid` | info | A payment succeeded. |
| `billing payment failed` | warn | A payment attempt failed. |
| `webhook event could not be applied` | error | The service skipped a Razorpay event. `reason` gives the cause. |
| `invoice email sent` | info | The subscriber got the invoice. |
| `invoice email skipped` | info | SMTP is not set, or the order has no email address. |
| `app webhook delivered` | info | The application accepted a callback. |
| `app webhook skipped` | info | The app has no callback URL. |
| `job attempt failed` | error | A job failed. `willRetry` shows if the service tries again. |
| `unexpected error` | error | A request failed because of a defect or an unavailable system. |

## Procedure 1: Monitor the service

1. Configure your monitor to send `GET <PUBLIC_URL>/health` each minute.
2. Make sure that the response is `200 { "status": "ok" }`.
3. Configure an alert for `error` messages in the log.

## Procedure 2: Make a backup

1. Make a backup of the database:

    ```bash
    pg_dump --format=custom --file=billing-$(date +%F).dump "$DATABASE_URL"
    ```

2. Copy the file to a different computer or to storage.
3. Keep a copy of `.env` in a safe place. Without `SESSION_SECRET` and the Razorpay secrets, a restored service cannot operate.

Do a backup each day, and before each update.

:::caution
Protect the backup files. They contain personal data and payment data.
:::

## Procedure 3: Restore a backup

1. Stop the service.
2. Create an empty database.
3. Restore the backup:

    ```bash
    pg_restore --no-owner --dbname="$DATABASE_URL" billing-2026-12-17.dump
    ```

4. Start the service.
5. Sign in to the dashboard, and make sure that the payments are there.

## Find skipped payment events

```sql
SELECT provider_event_id, provider_event_name, failure_reason, created_at
FROM billing_events
WHERE failure_reason IS NOT NULL
ORDER BY created_at DESC;
```

## Find events that were not processed

```sql
SELECT provider_event_id, provider_event_name, created_at
FROM billing_events
WHERE processed_at IS NULL
ORDER BY created_at;
```

Razorpay sends these events again. If an event stays without a processed time for more than one hour, read the log for `unexpected error`.

## Find failed jobs

```sql
SELECT id, type, attempts, last_error, created_at
FROM jobs
WHERE failed_at IS NOT NULL
ORDER BY created_at DESC;
```

## Procedure 4: Send a failed job again

1. Correct the cause in `last_error`. For example, start the application or correct the callback URL.
2. Find the job ID. Refer to [Find failed jobs](#find-failed-jobs).
3. Put the job back in the queue:

    ```sql
    UPDATE jobs
    SET failed_at = NULL, attempts = 0, run_at = now(), last_error = NULL
    WHERE id = '<job id>';
    ```

4. In approximately 2 seconds, the service does the job again.
5. Make sure that the log contains `app webhook delivered` or `invoice email sent`.

The callback has the same event `id` as before. An application that records event IDs does not apply it two times.

## Troubleshooting

| Problem | Cause | Corrective action |
|---|---|---|
| `start.sh` stops with `.env does not exist`. | The configuration file is not there. | Copy `.env.example` to `.env`, and set the values. |
| `start.sh` stops with `Invalid server configuration` and `<NAME> is not set`. | A necessary variable is not in `.env`. | Add the variable. Refer to [Configuration](../configuration/). |
| `start.sh` stops with `Missing Razorpay environment variables`. | A Razorpay variable is not in `.env`. | Add the variable. The names start with `RAZORPAY_`. |
| The service stops with `ECONNREFUSED` or `database "…" does not exist`. | PostgreSQL does not operate, or the database does not exist. | Start PostgreSQL. Create the database. Examine `DATABASE_URL`. |
| `start.sh` stops with `Port … is already in use`. | A different program uses the backend, dashboard, or documentation port. | Stop the other program, or start with a different port. The message gives the variable to set, for example `DOCS_PORT=4421 ./start.sh`. |
| `start.sh` shows `Documentation: not started`. | The documentation needs Node.js 22.23.4 or higher, and nvm does not have it. | Run `nvm install 22.24.0`. Then start the script again. |
| The browser shows `Dashboard not built`. | The service cannot find the built dashboard. | Use `./start.sh prod`, or run `yarn build:web`. |
| Sign-in gives "Too many requests". | 10 sign-in attempts in 15 minutes from one IP address. | Wait 15 minutes. |
| A payment stays `created` after the subscriber paid. | Razorpay did not send the event, or the signature failed. | In the Razorpay dashboard, examine the webhook log. Make sure that `RAZORPAY_WEBHOOK_SECRET` is correct. |
| The Razorpay webhook log shows `400` with `invalid_webhook_signature`. | The webhook secret is different in Razorpay and in `.env`. | Make the two secrets the same. Restart the service. |
| A checkout gives `502` `provider_request_failed`. | Razorpay rejected the API key, or Razorpay is not available. | Examine `RAZORPAY_KEY_ID` and `RAZORPAY_KEY_SECRET`. |
| The subscriber got no invoice. | SMTP is not set, or the SMTP server rejected the email. | Read the log for `invoice email skipped` or `job attempt failed`. Correct the SMTP settings. |
| The application got no callback. | The app has no callback URL, or the application did not send `2xx`. | Read the log for `app webhook skipped` or `job attempt failed`. Then use Procedure 4. |
| The pricing page shows "This page does not exist". | The app ID is not correct, or the app is archived. | Copy the address again from the **Integrate** tab. |
| The pricing page shows "No plans are available yet". | The app has no plan for sale. | Add a plan, or resume a paused plan. |
| The application gets `401` `invalid_api_key`. | The key is not correct, or somebody rotated it. | Copy the current key from the **Integrate** tab. If necessary, rotate it. |
