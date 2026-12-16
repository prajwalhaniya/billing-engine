# Installation

Use this procedure to install billing-engine in a host application.

## Prerequisites

Make sure that the host application has these items:

- Node.js 20 or higher.
- Express 5.
- TypeORM 0.3 with the `pg` driver.
- PostgreSQL 13 or higher. The schema uses the `gen_random_uuid()` function.
- The `reflect-metadata` package.
- An authentication middleware that identifies the user.

## Procedure 1: Install the package

1. Open a terminal in the root directory of the host application.
2. Add the package:

    ```bash
    yarn add billing-engine
    ```

    If the package is in a local directory, add it with the path:

    ```bash
    yarn add file:../billing-engine
    ```

## Procedure 2: Create the start files

1. Run the `init` command:

    ```bash
    npx billing-engine init
    ```

2. Make sure that the command created these files:

    | File | Content |
    |---|---|
    | `src/billing/billing.ts` | The engine configuration |
    | `src/billing/billing-tables.sql` | The database schema |
    | `.env.example` | The names of the environment variables for the payment provider |

The `init` command has these options:

| Option | Default | Function |
|---|---|---|
| `--provider <name>` | `razorpay` | Selects the payment provider. |
| `--out <directory>` | `src/billing` | Sets the directory for the new files. |
| `--data-source <path>` | `../dal/dataSource.js` | Sets the import path of your TypeORM `DataSource`. The path is relative to the `--out` directory. |
| `--force` | Not set | Replaces the files if they exist. |

CAUTION: Do not use `--force` after you change `billing.ts`. The command replaces the file, and you lose your changes.

## Procedure 3: Create the database tables

1. Make sure that the `DATABASE_URL` environment variable contains the connection string.
2. Apply the schema:

    ```bash
    psql "$DATABASE_URL" -f src/billing/billing-tables.sql
    ```

3. Make sure that the database contains the `billing_orders` table.
4. Make sure that the database contains the `billing_events` table.

You can apply the schema again without damage. Each statement uses `IF NOT EXISTS`.

If you use TypeORM migrations, do not use the SQL file. Do this procedure instead:

1. Import `billingMigrations` from `billing-engine`.
2. Add `...billingMigrations` to the `migrations` list of your `DataSource`.
3. Run your migrations.

## Procedure 4: Register the entities

1. Open the file that contains your TypeORM `DataSource`.
2. Import `billingEntities`:

    ```ts
    import { billingEntities } from "billing-engine";
    ```

3. Add `...billingEntities` to the `entities` list:

    ```ts
    export const AppDataSource = new DataSource({
        type: "postgres",
        entities: [User, Link, ...billingEntities],
    });
    ```

## Procedure 5: Set the environment variables

CAUTION: Do not put the secret keys in source control. Other persons can use the keys to make payments in your account.

1. Get the key ID and the key secret from the Razorpay dashboard.
2. Get the webhook secret from the Razorpay dashboard.
3. Add the three values to the `.env` file of the host application:

    ```bash
    RAZORPAY_KEY_ID=rzp_live_xxxxxxxx
    RAZORPAY_KEY_SECRET=xxxxxxxx
    RAZORPAY_WEBHOOK_SECRET=xxxxxxxx
    ```

4. Load the `.env` file before the application imports `billing.ts`:

    ```bash
    node -r dotenv/config ./dist/server.js
    ```

CAUTION: Do not call `dotenv.config()` in `server.ts` to load these values. ES modules import `billing.ts` before that call, so the variables are not set.

If a variable is not set, the application stops at start. The error message gives the names of the variables that are not set.

## Procedure 6: Configure the plans and the hook

1. Open `src/billing/billing.ts`.
2. Change the `plans` object to your products. Write each amount in minor units.
3. Change `resolveCustomerId` so that it returns the ID of the signed-in user.
4. Write the `onPaymentSucceeded` hook. Use the `transaction` parameter for all database changes.

    ```ts
    hooks: {
        async onPaymentSucceeded({ order, transaction }) {
            await transaction.update(User, { id: order.customerId }, { tier: TIER_BY_PLAN[order.planId] });
        },
    },
    ```

Refer to [03-configuration.md](03-configuration.md) for all options.

## Procedure 7: Mount the routers

CAUTION: Mount the webhook router before `express.json()`. If `express.json()` reads the body first, billing-engine cannot verify the signature.

1. Open the file that creates the Express application.
2. Import the engine:

    ```ts
    import { billing } from "./billing/billing.js";
    ```

3. Mount the webhook router before the JSON parser:

    ```ts
    app.use("/webhooks", billing.webhookRouter);
    app.use(express.json());
    ```

4. Mount the checkout router after your authentication middleware:

    ```ts
    app.use("/api/billing", verifyRequest(), billing.checkoutRouter);
    ```

If your application must parse JSON before all routes, keep the raw body on `req.rawBody`:

```ts
app.use(express.json({
    verify: (req, _res, buffer) => {
        req.rawBody = buffer.toString();
    },
}));
```

## Procedure 8: Configure the webhook in the payment provider

Do the steps in [06-webhooks.md](06-webhooks.md#procedure-configure-the-razorpay-webhook).

## Procedure 9: Do a test of the installation

1. Start the host application.
2. Send this request with a valid user token:

    ```bash
    curl -X POST http://localhost:3000/api/billing/orders \
        -H "Authorization: Bearer <token>" \
        -H "Content-Type: application/json" \
        -d '{"planId":"pro"}'
    ```

3. Make sure that the response status is `201`.
4. Make sure that the response contains `orderId` and `checkoutParams`.
5. Make sure that the `billing_orders` table contains a row with the status `created`.

If the test fails, refer to [09-troubleshooting.md](09-troubleshooting.md).
