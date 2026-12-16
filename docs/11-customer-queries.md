# Customer queries

This document gives the customer queries that a host application can make. It also tells you how to find if an email address belongs to a paid customer.

## Two types of query

| Type | Who calls it | Which customer | Where |
|---|---|---|---|
| HTTP endpoint | The frontend | Only the signed-in customer | `checkoutRouter` |
| Service method | Your server code | Any customer | `billing.service` |

The HTTP endpoints get the customer from `resolveCustomer`. A customer cannot read the data of a different customer.

The service methods do not do an authentication check. Your server code must do the check before it calls a method.

## Query list

### HTTP endpoints for the signed-in customer

| Question | Endpoint | Result |
|---|---|---|
| Who is the signed-in customer? | `GET /api/billing/me` | `customer`: the ID, the email address, and the name |
| Which plan does the customer have now? | `GET /api/billing/me` | `subscription.planId` and `subscription.status` |
| When does the access end? | `GET /api/billing/me` | `subscription.expiresAt`. It is `null` for lifetime access. |
| Which orders did the customer make? | `GET /api/billing/me/orders` | The last 50 orders. The newest order is first. |
| What is the status of one order? | `GET /api/billing/orders/:orderId` | The order and its status |
| Which plans can a customer buy? | `GET /api/billing/plans` | All plans |

Refer to [04-http-api.md](04-http-api.md) for the full responses.

### Service methods for your server code

| Question | Method | Result |
|---|---|---|
| Which plan does customer X have, and until which date? | `getCustomerSubscription(customerId)` | `CustomerSubscription` |
| Is this email address a paid customer? | `getSubscriptionsByEmail(email)` | `CustomerSubscriptionMatch[]` |
| Which orders did customer X make? | `listCustomerOrders(customerId, limit)` | `BillingOrder[]`. The newest order is first. |
| What is the status of order Y of customer X? | `getCustomerOrder(orderId, customerId)` | `BillingOrder`, or the error `order_not_found` |
| Which plans exist? | `listPlans()` | `PlanCatalog` |

`CustomerSubscription` has these fields:

| Field | Function |
|---|---|
| `status` | `active`: the customer has access now. `expired`: the last access period ended. `none`: the customer has no paid order. |
| `planId` | The plan of the current access period. If the status is `expired`, the plan of the last period. |
| `orderId` | The order that started the current access period. |
| `startsAt` | The start of the current access period. |
| `expiresAt` | The date when the access ends. It is `null` for lifetime access and for the status `none`. |

Refer to [03-configuration.md](03-configuration.md#access-periods) for the rules that calculate the access periods.

## Procedure: Find if an email address belongs to a paid customer

CAUTION: Do not make this query available to customers or to the public. Other persons can use it to find who your customers are.

1. Call `getSubscriptionsByEmail` with the email address:

    ```ts
    const matches = await billing.service.getSubscriptionsByEmail("asha@example.com");
    ```

2. Examine the result:

    ```ts
    const hasPaidBefore = matches.length > 0;
    const hasAccessNow = matches.some((match) => match.subscription.status === "active");
    ```

    | Value | Meaning |
    |---|---|
    | `hasPaidBefore` | The email address has a minimum of one paid order that is not fully refunded. |
    | `hasAccessNow` | The email address has access now. |

3. If you must know the customer, read `match.customerId`.

billing-engine changes the email address to lowercase before the query. It also removes the spaces at the start and at the end. Thus `" Asha@Example.com "` and `"asha@example.com"` give the same result.

### Rules for the email query

- billing-engine stores the email address on each order at checkout. If a customer changes the email address later, the query finds the old orders only with the old email address.
- Orders from a version without customer email do not have an email address. The query does not find these orders. Use `getCustomerSubscription` with the customer ID for these customers.
- Two customer IDs can use the same email address. Then the result has one item for each customer ID.
- If the email address has no paid order, the result is an empty list.

### Example: An admin endpoint

Put the query behind your admin authentication:

```ts
app.get("/admin/customers/paid-status", requireAdmin(), async (request, response) => {
    const email = String(request.query.email ?? "");
    const matches = await billing.service.getSubscriptionsByEmail(email);

    response.json({
        email,
        hasPaidBefore: matches.length > 0,
        hasAccessNow: matches.some((match) => match.subscription.status === "active"),
        customers: matches,
    });
});
```

## Customer data in hooks

Each hook gets the `order`. Use these fields to get the customer:

| Field | Content |
|---|---|
| `order.customerId` | The customer ID from `resolveCustomer` |
| `order.customerEmail` | The email address at checkout, in lowercase |
| `order.customerName` | The name at checkout, or `null` |
| `order.accessDurationDays` | The number of days of access, or `null` for lifetime access |

For example, use `order.customerEmail` in `onPaymentSucceeded` to send a receipt.
