import type { MoneyTotal } from "./types";

export function formatMoney(amountMinor: number, currency: string): string {
    return new Intl.NumberFormat("en-IN", { style: "currency", currency }).format(amountMinor / 100);
}

export function formatMoneyTotals(totals: MoneyTotal[]): string {
    if (totals.length === 0) {
        return formatMoney(0, "INR");
    }
    return totals.map((total) => formatMoney(total.amountMinor, total.currency)).join(" + ");
}

export function parseMajorAmount(typedAmount: string): number | null {
    const digits = typedAmount.replace(/[₹$,\s]/g, "");
    if (!/^\d+(\.\d{1,2})?$/.test(digits)) {
        return null;
    }
    const amountMinor = Math.round(Number(digits) * 100);
    return amountMinor > 0 ? amountMinor : null;
}

export function toMajorUnits(amountMinor: number): string {
    return (amountMinor / 100).toString();
}

export function formatDate(isoDate: string | null): string {
    return isoDate ? new Date(isoDate).toLocaleDateString("en-IN", { dateStyle: "medium" }) : "—";
}
