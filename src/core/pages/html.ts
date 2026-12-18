const HTML_ESCAPES: Record<string, string> = {
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
};

export function escapeHtml(text: string | null | undefined): string {
    return (text ?? "").replace(/[&<>"']/g, (character) => HTML_ESCAPES[character]);
}

export function serializeForInlineScript(value: unknown): string {
    return JSON.stringify(value)
        .replace(/</g, "\\u003c")
        .replace(/\u2028/g, "\\u2028")
        .replace(/\u2029/g, "\\u2029");
}

export function formatMoney(amountMinor: number, currency: string): string {
    return new Intl.NumberFormat("en-IN", { style: "currency", currency }).format(amountMinor / 100);
}
