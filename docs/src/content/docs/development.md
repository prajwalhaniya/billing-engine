---
title: "Development"
description: "Use these procedures to change, test, and build the service."
---
Use these procedures to change, test, and build the service.

## Source structure

| Location | Content |
|---|---|
| `src/core/main.ts` | The start point of the service. It loads the configuration, applies the migrations, and starts the server and the job worker. |
| `src/core/config.ts` | Reads and examines the environment variables. Only this file reads `process.env`. |
| `src/core/http/` | The Express application, the routers, the authentication, the input schemas, and the error handler. |
| `src/core/auth/` | Admin setup, sign-in, sessions, and password hashes. |
| `src/core/apps/`, `src/core/plans/` | Apps, API keys, and plans. |
| `src/core/subscribers/` | Subscribers: the users of each app. |
| `src/core/subscriptions/` | Subscriptions, access periods, grants, cancellations, and their history. This part does not know about orders. `paymentListener.ts` connects it to the payments part. |
| `src/core/payments/` | Checkouts, order status, and the payment hooks. The hooks tell a `PaymentOutcomeListener` about paid and refunded orders. This part does not know about subscriptions. |
| `src/core/appEvents.ts` | Puts the callback events for the apps in the job queue. |
| `src/core/reports/` | The queries of the dashboard pages. |
| `src/core/invoices/`, `src/core/mail/` | Invoice details, invoice HTML, and SMTP. |
| `src/core/jobs/` | The job queue, the job worker, and the job handlers. |
| `src/core/pages/` | The HTML of the pricing page. |
| `src/core/entities/` | The TypeORM entities of the service tables, one entity in each file. `index.ts` contains the list of all service entities. |
| `src/core/schema.ts` | The SQL migrations of the service tables. |
| `src/domain/` | The payment rules: orders, events, and status changes. This part does not know the provider. |
| `src/providers/` | The provider interface and the Razorpay adapter. |
| `src/data-access/` | The repository and the migrations of the order and event tables. The entities are in `src/data-access/entities/`. |
| `src/entry-points/http/` | The payment webhook router. Library mode also uses the checkout router. |
| `src/createBillingEngine.ts` | Library mode only. Refer to [Library mode](../library-mode/). |
| `web/` | The dashboard: React, Vite, and Tailwind. |
| `docs/` | The documentation website: Astro Starlight. The pages are in `docs/src/content/docs/`. |
| `test/` | The tests. `test/core/` contains the tests of the service. |
| `start.sh` | Starts the service in development or production mode. |

## Procedure 1: Start for development

1. Install the dependencies:

    ```bash
    yarn install
    ```

2. Make sure that `.env` exists and is correct.
3. Start the backend, the dashboard, and the documentation:

    ```bash
    ./start.sh
    ```

4. Open the dashboard at `http://127.0.0.1:5173`.
5. Open the documentation at `http://127.0.0.1:4321/billing-engine/`.

The backend restarts after each change in `src/`. The dashboard reloads after each change in `web/src/`. The documentation reloads after each change in `docs/src/`.

## Procedure 2: Do the checks

1. Do a type check of the backend:

    ```bash
    yarn typecheck
    ```

2. Run the tests:

    ```bash
    TEST_DATABASE_URL=postgres://localhost/postgres yarn test
    ```

3. Make sure that the output shows `fail 0`.
4. Build the backend and the dashboard:

    ```bash
    yarn build
    yarn build:web
    ```

The end-to-end tests need `TEST_DATABASE_URL`. It must point to a PostgreSQL database where the user can create databases. Each test run creates a new database and removes it at the end. If you do not set `TEST_DATABASE_URL`, the end-to-end tests are skipped.

## Tests

| File | Scope |
|---|---|
| `test/core/serverFlow.test.ts` | The full flow on a real database: setup, apps, plans, keys, checkout, payment event, subscription, subscribers, grants, cancellations, jobs, callbacks, reports, pricing page, and schema drift. |
| `test/core/billingPeriods.test.ts` | Access period calculation. |
| `test/core/security.test.ts` | Passwords, API keys, callback signatures, and HTML escaping. |
| `test/billingService.test.ts` | The payment rules with an in-memory repository. |
| `test/subscriberSubscription.test.ts` | The subscription calculation of library mode. |
| `test/razorpayProvider.test.ts` | The Razorpay adapter. |
| `test/httpRouters.test.ts` | The webhook router and the library checkout router. |

Each test name has three parts: the unit, the condition, and the expected result.

## Procedure 3: Change the database schema

1. Add the column to the entity file, for example `src/core/entities/planEntity.ts`. For a new table, make a new `<name>Entity.ts` file in `src/core/entities/`. Then add the class to the list in `src/core/entities/index.ts`.
2. Add a new migration class to `src/core/schema.ts`. Write the SQL with `IF NOT EXISTS`.
3. Give each index and each constraint the same name in the entity and in the SQL.
4. Add the migration class to `serverMigrations` in `src/core/serverRuntime.ts`.
5. Run the tests.
6. Make sure that the test `finds no drift` passes.

:::caution
Do not change a migration that a released version contains. Add a new migration. The service applies each migration only one time.
:::

## Procedure 4: Add a dashboard page

1. Create the page in `web/src/app/plugins/<name>/index.tsx`.
2. Add the route in `web/src/routes/index.tsx`.
3. Add the menu item in `web/src/components/app-sidebar.tsx`.
4. Add the page title in `web/src/app/partials/pluginHeader/index.tsx`.
5. Use `apiGet`, `apiPost`, `apiPut`, `apiPatch`, and `apiDelete` from `web/src/services`. They show errors in a toast.
6. Build the dashboard:

    ```bash
    yarn build:web
    ```

## Procedure 5: Change the documentation

The documentation is an Astro Starlight website in `docs/`. Each page is one Markdown file in `docs/src/content/docs/`. The home page is `index.mdx`.

:::caution
Use Node.js 22.23.4 or higher for the documentation. Astro does not install on older versions.
:::

1. Go to the documentation directory, and select the Node.js version:

    ```bash
    cd docs
    nvm use
    ```

2. Install the dependencies:

    ```bash
    yarn install
    ```

3. Start the preview:

    ```bash
    yarn dev
    ```

4. Open `http://localhost:4321/billing-engine/`.
5. Change the page in `docs/src/content/docs/`. The preview reloads automatically.
6. Build the site and check the links:

    ```bash
    yarn build
    ```

7. Make sure that the output shows `No broken links`.

Each page starts with a `title` and a `description` between `---` lines. Do not write a `#` heading. Starlight shows the title.

For a link to a different page, use `../<page name>/`. For a link to a heading, add `#<heading id>`, for example `../installation/#procedure-2-start-the-service`.

For a caution, use this format:

```md
:::caution
Do this. The reason is this.
:::
```

To add a new page, do these steps:

1. Create the file in `docs/src/content/docs/`, for example `refunds.md`.
2. Add the page name, for example `"refunds"`, to the `sidebar` in `docs/astro.config.mjs`.

The build stops if a link goes to a page or a heading that does not exist.

When you push a change in `docs/` to `main`, the `Documentation` workflow builds the site and publishes it to GitHub Pages.

## Code standard

- Indent with four spaces.
- Use the names of the business domain. Do not use names such as `data` or `result`.
- Do not write comments if a better name can give the same information.
- Validate all external input with a `zod` schema at the HTTP boundary.
- Throw `ServerError` or `BillingError` for errors that the client can correct.
- Keep the route handlers short. Put the work in a service function.
