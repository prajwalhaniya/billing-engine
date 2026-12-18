---
title: "Installation"
description: "Use these procedures to install, start, update, and stop the service."
---
Use these procedures to install, start, update, and stop the service.

## Requirements

| Item | Version |
|---|---|
| Node.js | 20 or higher |
| Yarn | 1 |
| PostgreSQL | 13 or higher |
| Razorpay account | Test mode or live mode |
| SMTP server | Optional. Necessary only for invoice emails. |

## Procedure 1: Install the service

1. Get the source code:

    ```bash
    git clone <repository URL> billing-engine
    cd billing-engine
    ```

2. Create an empty database:

    ```bash
    createdb billing
    ```

3. Copy the example configuration:

    ```bash
    cp .env.example .env
    ```

4. Make a session secret:

    ```bash
    openssl rand -hex 32
    ```

5. Open `.env`.
6. Write the session secret in `SESSION_SECRET`.
7. Set `DATABASE_URL` to the connection string of the database from step 2.
8. Set `PUBLIC_URL` to the address of the service, for example `https://pay.example.com`.
9. Set `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, and `RAZORPAY_WEBHOOK_SECRET`. Refer to [Razorpay](../razorpay/).
10. Optional: set the SMTP variables. Refer to [Configuration](../configuration/#email).

:::caution
Do not put `.env` in source control. Other persons can use the secrets in it to read your data and to change your Razorpay account.
:::

## Procedure 2: Start the service

1. Start the service in production mode:

    ```bash
    ./start.sh prod
    ```

2. Make sure that the output contains `billing server listening`.
3. Open `PUBLIC_URL` in a browser.
4. Create the admin account. The password must have a minimum of 10 characters.

The script does these steps:

1. It makes sure that Node.js 20 or higher and Yarn are installed.
2. It makes sure that `.env` exists.
3. It installs the dependencies if they are not installed.
4. It examines the configuration. If a value is not correct, it stops and gives the name of the value.
5. It builds the backend and the dashboard.
6. It starts one server. This server sends the dashboard and the API.

The service applies the database migrations at each start. You do not run SQL manually.

Only the first person who opens the dashboard can create the admin account. After that, the setup page shows the sign-in form.

:::caution
Create the admin account immediately after the first start. Until you do, any person who opens the dashboard can create it.
:::

## Procedure 3: Keep the service on with systemd

1. Create the file `/etc/systemd/system/billing-engine.service`:

    ```ini
    [Unit]
    Description=billing-engine
    After=network.target postgresql.service

    [Service]
    WorkingDirectory=/opt/billing-engine
    ExecStart=/opt/billing-engine/start.sh prod
    Restart=always
    User=billing

    [Install]
    WantedBy=multi-user.target
    ```

2. Change `/opt/billing-engine` to the directory of the source code.
3. Change `billing` to the user that operates the service.
4. Start the service:

    ```bash
    sudo systemctl daemon-reload
    sudo systemctl enable --now billing-engine
    ```

5. Make sure that the service operates:

    ```bash
    systemctl status billing-engine
    curl http://127.0.0.1:3005/health
    ```

You can also use PM2 or a different process manager. Use `./start.sh prod` as the start command.

## Procedure 4: Put HTTPS in front of the service

:::caution
Use HTTPS in production. With HTTP, other persons can read the session cookie and the payment data.
:::

1. Install a reverse proxy, for example Caddy or nginx.
2. Send the traffic for your domain to `127.0.0.1:3005`. Caddy example:

    ```text
    pay.example.com {
        reverse_proxy 127.0.0.1:3005
    }
    ```

3. Set `PUBLIC_URL` to the HTTPS address, for example `https://pay.example.com`.
4. Restart the service.

When `PUBLIC_URL` starts with `https://`, the service sets the `Secure` flag on the session cookie.

## Procedure 5: Start the service for development

1. Do steps 1 to 10 of Procedure 1. For development, you can set `PUBLIC_URL` to `http://localhost:3005`.
2. Start the backend, the dashboard, and the documentation:

    ```bash
    ./start.sh
    ```

3. Open the dashboard at `http://127.0.0.1:5173`.
4. Open the documentation at `http://127.0.0.1:4321/billing-engine/`.
5. To stop all processes, press **Ctrl+C**.

| Process | Address | Port variable | Default port |
|---|---|---|---|
| Backend | `http://localhost:3005` | `PORT` in `.env` | `3005` |
| Dashboard | `http://127.0.0.1:5173` | `DASHBOARD_PORT` | `5173` |
| Documentation | `http://127.0.0.1:4321/billing-engine/` | `DOCS_PORT` | `4321` |

In development mode, the backend restarts after each change in `src/`. The dashboard and the documentation reload automatically.

Before the script starts a process, it makes sure that the port is free. If a port is not free, the script stops and gives the port. Set a different port, for example:

```bash
DASHBOARD_PORT=5273 DOCS_PORT=4421 ./start.sh
```

The documentation needs Node.js 22.23.4 or higher. If the current Node.js is older, the script uses the version in `docs/.nvmrc` through nvm. If that version is not installed, the script starts the backend and the dashboard without the documentation. It shows the command to install the correct version.

## Procedure 6: Update the service

1. Make a backup of the database. Refer to [Operations](../operations/#procedure-2-make-a-backup).
2. Get the new source code:

    ```bash
    git pull
    ```

3. Restart the service, for example:

    ```bash
    sudo systemctl restart billing-engine
    ```

4. Make sure that the log contains `database ready`. This line gives the migrations that the service applied.

## Procedure 7: Stop the service

1. Send the `SIGTERM` signal, or press **Ctrl+C**.

The service stops to accept requests. It completes the current job. Then it closes the database connection. If this takes more than 10 seconds, the process stops immediately.
