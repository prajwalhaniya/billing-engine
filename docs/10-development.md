# Development

Use these procedures to change, build, and test billing-engine.

## Prerequisites

- Node.js 20 or higher.
- Yarn 1.
- PostgreSQL 13 or higher, for the end-to-end test only.

## Procedure 1: Install the dependencies

1. Open a terminal in the billing-engine directory.
2. Install the dependencies:

    ```bash
    yarn install
    ```

## Procedure 2: Do the checks

1. Do a type check:

    ```bash
    yarn typecheck
    ```

2. Run the tests:

    ```bash
    yarn test
    ```

3. Make sure that the test output shows `fail 0`.
4. Build the package:

    ```bash
    yarn build
    ```

5. Make sure that the `dist/` directory contains `index.js` and `providers/razorpay/index.js`.

## Test files

| File | Scope |
|---|---|
| `test/billingService.test.ts` | The status rules, the hooks, duplicates, and amount checks. It uses an in-memory repository. |
| `test/razorpayProvider.test.ts` | The Razorpay adapter: orders, signatures, and event conversion. It uses a stub client. |
| `test/httpRouters.test.ts` | The HTTP status codes and the raw body rules. It uses a real Express server on a random port. |
| `test/fakes.ts` | The in-memory repository, a fake provider, and helper functions. |

Each test name has three parts: the unit, the condition, and the expected result.

## Procedure 3: Do a test in a host application

1. Make a package file:

    ```bash
    npm pack
    ```

2. Open a terminal in the host application.
3. Add the package file:

    ```bash
    yarn add file:/path/to/billing-engine-0.1.0.tgz
    ```

4. Run `npx billing-engine init`.
5. Do a type check of the host application.

## Procedure 4: Do a schema check

Do this procedure after you change `src/data-access/entities.ts` or `src/data-access/schema.ts`.

1. Create an empty database:

    ```bash
    createdb billing_engine_check
    ```

2. Apply the schema:

    ```bash
    node dist/cli/index.js sql | psql -d billing_engine_check
    ```

3. Ask TypeORM for the differences between the entities and the database:

    ```js
    const changes = await dataSource.driver.createSchemaBuilder().log();
    console.log(changes.upQueries);
    ```

4. Make sure that the list is empty.
5. Remove the database:

    ```bash
    dropdb billing_engine_check
    ```

CAUTION: Give each index and each constraint the same name in the entity and in the SQL. If the names are different, TypeORM tries to change the schema of the host application.

## Code standard

- Indent with four spaces.
- Use the names of the business domain. Do not use names such as `data` or `result`.
- Do not write comments if a better name can give the same information.
- Throw a `BillingError` for each failure that the client can correct.
- Read `process.env` only in the configuration file of an adapter.
