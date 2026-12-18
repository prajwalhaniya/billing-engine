import type { BillingOrder } from "../../data-access/entities/billingOrderEntity.js";
import type { AppEntity } from "../entities/appEntity.js";
import type { InvoiceSettingsEntity } from "../entities/invoiceSettingsEntity.js";
import type { PlanEntity } from "../entities/planEntity.js";
import { escapeHtml, formatMoney } from "../pages/html.js";

export interface InvoiceContent {
    order: BillingOrder;
    plan: PlanEntity;
    app: AppEntity;
    settings: InvoiceSettingsEntity | null;
}

export function invoiceNumber(order: BillingOrder): string {
    return `INV-${order.id.slice(0, 8).toUpperCase()}`;
}

export function renderInvoiceHtml({ order, plan, app, settings }: InvoiceContent): string {
    const total = formatMoney(order.amountMinor, order.currency);
    const paidOn = (order.paidAt ?? order.createdAt).toLocaleDateString("en-IN", { dateStyle: "medium" });
    const businessName = settings?.businessName || app.name;

    return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<title>Invoice ${escapeHtml(invoiceNumber(order))}</title>
<style>
  body { margin: 0; padding: 32px; background: #f9fafb; color: #111827; font-family: -apple-system, "Segoe UI", Roboto, Arial, sans-serif; }
  .invoice { max-width: 760px; margin: auto; background: #fff; border: 1px solid #e5e7eb; border-radius: 10px; padding: 32px; position: relative; }
  .paid { position: absolute; top: 24px; right: 24px; padding: 6px 12px; border-radius: 999px; font-size: 12px; font-weight: 600; background: #dcfce7; color: #166534; }
  h1 { margin: 0; font-size: 22px; color: #2563eb; }
  .muted { color: #6b7280; font-size: 13px; margin: 4px 0; }
  .columns { display: flex; justify-content: space-between; gap: 24px; margin-top: 24px; font-size: 13px; }
  table { width: 100%; border-collapse: collapse; margin-top: 24px; font-size: 13px; }
  th { background: #f3f4f6; text-align: left; padding: 10px; border-bottom: 1px solid #e5e7eb; }
  td { padding: 10px; border-bottom: 1px solid #e5e7eb; }
  .right { text-align: right; }
  .total { display: flex; justify-content: space-between; width: 280px; margin: 24px 0 0 auto; font-size: 16px; font-weight: 700; }
  .footer { margin-top: 32px; font-size: 12px; color: #6b7280; }
</style>
</head>
<body>
<div class="invoice">
  <div class="paid">PAID</div>
  <h1>${escapeHtml(businessName)}</h1>
  ${optionalLine(settings?.businessEmail)}
  ${optionalLine(settings?.businessPhone)}
  ${optionalLine(settings?.businessWebsite)}
  ${optionalLine(formatAddress(settings))}
  ${settings?.taxNumber ? `<p class="muted"><strong>${escapeHtml(settings.taxName || "Tax ID")}:</strong> ${escapeHtml(settings.taxNumber)}</p>` : ""}

  <div class="columns">
    <div>
      <strong>Billed to</strong>
      ${optionalLine(order.subscriberName)}
      ${optionalLine(order.subscriberEmail)}
    </div>
    <div class="right">
      <p class="muted">Invoice ${escapeHtml(invoiceNumber(order))}</p>
      <p class="muted">Paid on ${escapeHtml(paidOn)}</p>
      ${order.providerPaymentId ? `<p class="muted">Payment ${escapeHtml(order.providerPaymentId)}</p>` : ""}
    </div>
  </div>

  <table>
    <thead><tr><th>Description</th><th class="right">Amount</th></tr></thead>
    <tbody>
      <tr>
        <td>${escapeHtml(app.name)} · ${escapeHtml(plan.name)} (${escapeHtml(plan.billingInterval)})</td>
        <td class="right">${escapeHtml(total)}</td>
      </tr>
    </tbody>
  </table>

  <div class="total"><span>Total</span><span>${escapeHtml(total)}</span></div>
  ${settings?.footerNote ? `<div class="footer">${escapeHtml(settings.footerNote)}</div>` : ""}
</div>
</body>
</html>`;
}

function optionalLine(text: string | null | undefined): string {
    return text ? `<p class="muted">${escapeHtml(text)}</p>` : "";
}

function formatAddress(settings: InvoiceSettingsEntity | null): string {
    if (!settings) {
        return "";
    }
    const cityLine = [settings.city, settings.state, settings.postalCode].filter(Boolean).join(", ");
    return [settings.addressLine1, settings.addressLine2, cityLine, settings.country].filter(Boolean).join(", ");
}
