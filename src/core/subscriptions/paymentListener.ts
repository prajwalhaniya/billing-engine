import type { PaymentOutcomeListener } from "../payments/paymentHooks.js";
import { applyPaidOrder, revokeForRefundedOrder } from "./subscriptionService.js";

export const subscriptionPaymentListener: PaymentOutcomeListener = {
    onOrderPaid: applyPaidOrder,
    onOrderFullyRefunded: revokeForRefundedOrder,
};
