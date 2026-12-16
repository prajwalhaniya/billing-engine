# billing-engine documentation

This directory contains the documentation website of billing-engine. The website uses Astro Starlight.

Read the documentation on the website: <https://prajwalhaniya.github.io/billing-engine/>

## Pages

The pages are Markdown files in [`src/content/docs/`](src/content/docs/). The order of the pages in the menu is in [`astro.config.mjs`](astro.config.mjs).

| Page | Content |
|---|---|
| [Overview](src/content/docs/overview.md) | The parts of the service, the terms, and the payment flow. |
| [Installation](src/content/docs/installation.md) | Install, start, update, and stop the service. |
| [Configuration](src/content/docs/configuration.md) | All environment variables, HTTPS, and email. |
| [Razorpay](src/content/docs/razorpay.md) | Connect Razorpay, and how the service processes payment events. |
| [Dashboard](src/content/docs/dashboard.md) | Use the dashboard: apps, plans, payments, customers, and invoices. |
| [Pricing page](src/content/docs/pricing-page.md) | The hosted pricing page of each app. |
| [Integrate your application](src/content/docs/integrate-your-application.md) | Checkout, access checks, and callback events. |
| [API reference](src/content/docs/api-reference.md) | All endpoints, fields, events, and errors. |
| [Billing rules](src/content/docs/billing-rules.md) | Order status, access periods, refunds, invoices, and jobs. |
| [Security](src/content/docs/security.md) | Secrets, keys, signatures, and the rotation of secrets. |
| [Operations](src/content/docs/operations.md) | Logs, backups, failed jobs, and troubleshooting. |
| [Add a payment provider](src/content/docs/add-payment-provider.md) | Add a new payment provider adapter. |
| [Development](src/content/docs/development.md) | Source structure, tests, builds, and changes to this documentation. |
| [Library mode](src/content/docs/library-mode.md) | Use billing-engine inside one Express application. |
| [About these docs](src/content/docs/about-these-docs.md) | The document list and the writing standard. |

## Preview the website

Use Node.js 22.23.4 or higher.

1. Select the Node.js version and install the dependencies:

    ```bash
    cd docs
    nvm use
    yarn install
    ```

2. Start the preview:

    ```bash
    yarn dev
    ```

3. Open `http://localhost:4321/billing-engine/`.

To build the website and check all links, run `yarn build`.

For the writing rules and the procedure to add a page, refer to [Development](src/content/docs/development.md#procedure-5-change-the-documentation).

When you push a change in `docs/` to `main`, the `Documentation` workflow publishes the website to GitHub Pages.
