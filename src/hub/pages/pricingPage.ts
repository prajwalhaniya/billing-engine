import type { HubApp, HubPlan } from "../entities.js";
import { escapeHtml, formatMoney, serializeForInlineScript } from "./html.js";

export function renderPricingPage(app: HubApp, plans: HubPlan[]): string {
    const planCards = plans.map(renderPlanCard).join("\n");
    const emptyState = `<p class="muted">No plans are available yet.</p>`;

    return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>${escapeHtml(app.name)} · Plans</title>
<style>
  * { box-sizing: border-box; }
  body { margin: 0; font-family: -apple-system, "Segoe UI", Roboto, Arial, sans-serif; background: #f3f4f6; color: #111827; }
  main { max-width: 1040px; margin: 0 auto; padding: 56px 16px; }
  h1 { text-align: center; font-size: 32px; margin: 0 0 8px; }
  .muted { color: #6b7280; text-align: center; }
  .grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(240px, 1fr)); gap: 20px; margin-top: 40px; }
  .card { background: #fff; border: 1px solid #e5e7eb; border-radius: 16px; padding: 24px; display: flex; flex-direction: column; gap: 12px; }
  .card h2 { margin: 0; font-size: 20px; }
  .price { font-size: 32px; font-weight: 700; }
  .price small { font-size: 14px; font-weight: 400; color: #6b7280; }
  button { border: 0; border-radius: 10px; padding: 12px; font-size: 15px; font-weight: 600; cursor: pointer; background: #111827; color: #fff; }
  button:disabled { opacity: .6; cursor: wait; }
  dialog { border: 0; border-radius: 16px; padding: 24px; width: min(420px, calc(100vw - 32px)); }
  dialog::backdrop { background: rgba(17, 24, 39, .5); }
  form { display: flex; flex-direction: column; gap: 12px; }
  label { display: flex; flex-direction: column; gap: 4px; font-size: 14px; }
  input { border: 1px solid #d1d5db; border-radius: 8px; padding: 10px; font-size: 15px; }
  .actions { display: flex; gap: 8px; }
  .actions button { flex: 1; }
  .secondary { background: #e5e7eb; color: #111827; }
  .notice { margin-top: 32px; padding: 16px; border-radius: 12px; text-align: center; display: none; }
  .notice.success { display: block; background: #dcfce7; color: #166534; }
  .notice.error { display: block; background: #fee2e2; color: #991b1b; }
  .notice.pending { display: block; background: #e0e7ff; color: #3730a3; }
</style>
</head>
<body>
<main>
  <h1>${escapeHtml(app.name)}</h1>
  <p class="muted">Choose the plan that fits you.</p>
  <div class="grid">${plans.length > 0 ? planCards : emptyState}</div>
  <div id="notice" class="notice" role="status"></div>
</main>

<dialog id="buyer-dialog">
  <form id="buyer-form">
    <h2 id="buyer-title" style="margin:0"></h2>
    <label>Name<input name="name" autocomplete="name" required maxlength="200" /></label>
    <label>Email<input name="email" type="email" autocomplete="email" required maxlength="254" /></label>
    <label>Phone (optional)<input name="phone" type="tel" autocomplete="tel" maxlength="20" /></label>
    <div class="actions">
      <button type="button" class="secondary" id="buyer-cancel">Cancel</button>
      <button type="submit" id="buyer-submit">Continue to payment</button>
    </div>
  </form>
</dialog>

<script id="pricing-data" type="application/json">${serializeForInlineScript({ appId: app.id, appName: app.name })}</script>
<script src="https://checkout.razorpay.com/v1/checkout.js"></script>
<script>
(() => {
  const { appId, appName } = JSON.parse(document.getElementById("pricing-data").textContent);
  const dialog = document.getElementById("buyer-dialog");
  const form = document.getElementById("buyer-form");
  const submitButton = document.getElementById("buyer-submit");
  const notice = document.getElementById("notice");
  let selectedPlan = null;

  const showNotice = (kind, text) => { notice.className = "notice " + kind; notice.textContent = text; };

  document.querySelectorAll("[data-plan-id]").forEach((button) => {
    button.addEventListener("click", () => {
      selectedPlan = { id: button.dataset.planId, name: button.dataset.planName };
      document.getElementById("buyer-title").textContent = "Get " + selectedPlan.name;
      dialog.showModal();
    });
  });
  document.getElementById("buyer-cancel").addEventListener("click", () => dialog.close());

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    submitButton.disabled = true;
    const fields = Object.fromEntries(new FormData(form));
    const body = { planId: selectedPlan.id, name: fields.name, email: fields.email };
    if (fields.phone) body.phone = fields.phone;

    try {
      const response = await fetch("/pay/" + appId + "/checkout", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(body),
      });
      const checkout = await response.json();
      if (!response.ok) throw new Error(checkout.error?.message || "Could not start the payment");
      dialog.close();
      openRazorpay(checkout);
    } catch (error) {
      showNotice("error", error.message);
    } finally {
      submitButton.disabled = false;
    }
  });

  function openRazorpay(checkout) {
    const widget = new Razorpay({
      ...checkout.checkoutParams,
      name: appName,
      description: selectedPlan.name,
      handler: () => waitForConfirmation(checkout.orderId),
    });
    widget.on("payment.failed", (failure) => showNotice("error", failure.error?.description || "Payment failed. Try again."));
    widget.open();
  }

  async function waitForConfirmation(orderId) {
    showNotice("pending", "Confirming your payment…");
    for (let attempt = 0; attempt < 30; attempt++) {
      const response = await fetch("/pay/orders/" + orderId + "/status");
      const { status } = await response.json();
      if (status === "paid") return showNotice("success", "Payment received. Thank you! A receipt is on its way to your email.");
      if (status === "failed") return showNotice("error", "The payment failed. Try again.");
      await new Promise((resolve) => setTimeout(resolve, 2000));
    }
    showNotice("pending", "We are still confirming your payment. You will get an email when it completes.");
  }
})();
</script>
</body>
</html>`;
}

export function renderNotFoundPage(): string {
    return `<!DOCTYPE html><html lang="en"><head><meta charset="UTF-8" /><title>Not found</title></head>
<body style="font-family: sans-serif; text-align: center; padding: 64px;"><h1>This page does not exist</h1></body></html>`;
}

function renderPlanCard(plan: HubPlan): string {
    return `<div class="card">
    <h2>${escapeHtml(plan.name)}</h2>
    <div class="price">${escapeHtml(formatMoney(plan.amountMinor, plan.currency))} <small>/ ${escapeHtml(intervalLabel(plan))}</small></div>
    <button type="button" data-plan-id="${escapeHtml(plan.id)}" data-plan-name="${escapeHtml(plan.name)}">Get ${escapeHtml(plan.name)}</button>
  </div>`;
}

function intervalLabel(plan: HubPlan): string {
    return plan.billingInterval === "yearly" ? "year" : "month";
}
