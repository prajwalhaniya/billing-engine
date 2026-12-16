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

export function toMinorUnits(majorAmount: string): number {
    return Math.round(Number(majorAmount) * 100);
}

export function toMajorUnits(amountMinor: number): string {
    return (amountMinor / 100).toString();
}

export function formatDate(isoDate: string | null): string {
    return isoDate ? new Date(isoDate).toLocaleDateString("en-IN", { dateStyle: "medium" }) : "—";
}
