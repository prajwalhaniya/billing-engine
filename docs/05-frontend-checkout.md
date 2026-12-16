# Frontend checkout

Use this procedure to connect a web frontend to billing-engine with Razorpay.

## Prerequisites

- The checkout router is mounted at `/api/billing`.
- The frontend can send authenticated requests to the host application.

## Procedure: Add the Razorpay checkout

1. Add the Razorpay checkout script to the HTML page:

    ```html
    <script src="https://checkout.razorpay.com/v1/checkout.js"></script>
    ```

2. Get the plans for the price page:

    ```js
    const { plans } = await api.get("/api/billing/plans");
    ```

3. Show each amount in major units. Divide `amountMinor` by 100 for INR.
4. When the customer selects a plan, create an order:

    ```js
    const checkout = await api.post("/api/billing/orders", { planId: "pro" });
    ```

5. Open the Razorpay widget with `checkoutParams`:

    ```js
    const widget = new Razorpay({
        ...checkout.checkoutParams,
        name: "Your product name",
        handler: () => waitForPayment(checkout.orderId),
    });
    widget.open();
    ```

6. Read the order status until it is `paid`, `failed`, or until the time limit:

    ```js
    async function waitForPayment(orderId) {
        for (let attempt = 0; attempt < 20; attempt++) {
            const order = await api.get(`/api/billing/orders/${orderId}`);
            if (order.status === "paid") return showSuccess();
            if (order.status === "failed") return showFailure();
            await new Promise((resolve) => setTimeout(resolve, 1500));
        }
        showPaymentInProgress();
    }
    ```

7. After the status is `paid`, load the user data again. The tier of the user is now different.

CAUTION: Do not give access to the customer from the Razorpay `handler` function. The handler runs in the browser, and a customer can change it.

## Notes

- The webhook can arrive some seconds after the customer pays. Thus, step 6 reads the status more than one time.
- If the status stays `created` after the time limit, tell the customer that the payment is in progress. The webhook changes the status later.
- If a payment fails, the customer can try again in the same widget. The order changes from `failed` to `paid`.
