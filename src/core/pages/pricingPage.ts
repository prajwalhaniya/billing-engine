import type { AppEntity } from "../entities/appEntity.js";
import type { PlanEntity } from "../entities/planEntity.js";
import { escapeHtml, serializeForInlineScript } from "./html.js";

const DEFAULT_SUBTITLE = "Choose the plan that fits you.";

export function renderPricingPage(app: AppEntity, plans: PlanEntity[]): string {
    const planCards = plans.map(renderPlanCard).join("\n");
    const headline = app.pricingHeadline || app.name;
    const subtitle = app.pricingSubtitle || DEFAULT_SUBTITLE;
    const emptyState = `<p class="empty">No plans are available yet.</p>`;

    return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>${escapeHtml(app.name)} · Plans</title>
<style>
  * { box-sizing: border-box; }
  body { margin: 0; min-height: 100vh; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Arial, sans-serif; background: #f6f7f9; color: #111827; }
  main { max-width: 1040px; margin: 0 auto; padding: 64px 16px 40px; }
  header { text-align: center; margin-bottom: 40px; }
  h1 { font-size: 30px; margin: 0 0 8px; letter-spacing: -0.02em; }
  .subtitle { margin: 0; color: #6b7280; font-size: 16px; }
  .plans { display: flex; flex-wrap: wrap; justify-content: center; gap: 24px; }
  .card { width: 300px; max-width: 100%; display: flex; flex-direction: column; background: #fff; border: 1px solid #e5e7eb; border-radius: 16px; padding: 32px 28px; text-align: center; box-shadow: 0 1px 2px rgba(16, 24, 40, .05); transition: transform .15s ease, box-shadow .15s ease; }
  .card:hover { transform: translateY(-2px); box-shadow: 0 12px 24px -8px rgba(16, 24, 40, .15); }
  .plan-name { margin: 0; font-size: 14px; font-weight: 600; letter-spacing: .06em; text-transform: uppercase; color: #4b5563; }
  .price { margin: 20px 0 4px; font-size: 44px; font-weight: 700; letter-spacing: -0.02em; line-height: 1.1; }
  .period { margin: 0; color: #6b7280; font-size: 15px; }
  .details { flex: 1; margin: 20px 0 24px; padding-top: 20px; border-top: 1px solid #f0f1f3; }
  .access { margin: 0; color: #374151; font-size: 14px; }
  .features { list-style: none; margin: 0; padding: 0; text-align: left; display: flex; flex-direction: column; gap: 10px; }
  .features li { display: flex; gap: 10px; align-items: flex-start; color: #374151; font-size: 14px; line-height: 1.45; }
  .features li::before { content: "✓"; flex-shrink: 0; width: 18px; height: 18px; border-radius: 999px; background: #dcfce7; color: #15803d; font-size: 11px; font-weight: 700; display: inline-flex; align-items: center; justify-content: center; margin-top: 1px; }
  .card button { width: 100%; }
  button { border: 0; border-radius: 10px; padding: 12px 16px; font-size: 15px; font-weight: 600; cursor: pointer; background: #111827; color: #fff; transition: background .15s ease; }
  button:hover { background: #1f2937; }
  button:disabled { opacity: .6; cursor: wait; }
  .empty { text-align: center; color: #6b7280; }
  .footer { margin-top: 40px; text-align: center; color: #9ca3af; font-size: 13px; }
  dialog { border: 0; border-radius: 16px; padding: 28px; width: min(420px, calc(100vw - 32px)); box-shadow: 0 24px 48px -12px rgba(16, 24, 40, .25); }
  dialog::backdrop { background: rgba(17, 24, 39, .5); }
  dialog h2 { margin: 0 0 4px; font-size: 20px; }
  form { display: flex; flex-direction: column; gap: 14px; }
  label { display: flex; flex-direction: column; gap: 6px; font-size: 14px; font-weight: 500; color: #374151; }
  input { border: 1px solid #d1d5db; border-radius: 8px; padding: 10px 12px; font-size: 15px; }
  input:focus { outline: 2px solid #111827; outline-offset: 1px; }
  .actions { display: flex; gap: 8px; margin-top: 4px; }
  .actions button { flex: 1; }
  .secondary, .secondary:hover { background: #f3f4f6; color: #111827; }
  .notice { max-width: 620px; margin: 32px auto 0; padding: 16px; border-radius: 12px; text-align: center; display: none; }
  .notice.success { display: block; background: #dcfce7; color: #166534; }
  .notice.error { display: block; background: #fee2e2; color: #991b1b; }
  .notice.pending { display: block; background: #e0e7ff; color: #3730a3; }
</style>
</head>
<body>
<main>
  <header>
    <h1>${escapeHtml(headline)}</h1>
    <p class="subtitle">${escapeHtml(subtitle)}</p>
  </header>
  <div class="plans">${plans.length > 0 ? planCards : emptyState}</div>
  <div id="notice" class="notice" role="status"></div>
  <p class="footer">Secure payments by Razorpay</p>
</main>

<dialog id="buyer-dialog">
  <form id="buyer-form">
    <h2 id="buyer-title"></h2>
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

function renderPlanCard(plan: PlanEntity): string {
    const isYearly = plan.billingInterval === "yearly";
    return `<div class="card">
    <h2 class="plan-name">${escapeHtml(plan.name)}</h2>
    <p class="price">${escapeHtml(formatPlanPrice(plan))}</p>
    <p class="period">per ${isYearly ? "year" : "month"}</p>
    <div class="details">${renderPlanDetails(plan, isYearly)}</div>
    <button type="button" data-plan-id="${escapeHtml(plan.id)}" data-plan-name="${escapeHtml(plan.name)}">Get ${escapeHtml(plan.name)}</button>
  </div>`;
}

function renderPlanDetails(plan: PlanEntity, isYearly: boolean): string {
    if (plan.features.length === 0) {
        return `<p class="access">Access for 1 ${isYearly ? "year" : "month"}</p>`;
    }
    const items = plan.features.map((feature) => `<li>${escapeHtml(feature)}</li>`).join("");
    return `<ul class="features">${items}</ul>`;
}

function formatPlanPrice(plan: PlanEntity): string {
    const isWholeAmount = plan.amountMinor % 100 === 0;
    return new Intl.NumberFormat("en-IN", {
        style: "currency",
        currency: plan.currency,
        minimumFractionDigits: isWholeAmount ? 0 : 2,
    }).format(plan.amountMinor / 100);
}
