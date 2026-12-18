import type { OrderStatus, SubscriberStatus } from "@/lib/types";

const STATUS_STYLES: Record<OrderStatus | SubscriberStatus, { label: string; className: string }> = {
    paid: { label: "Paid", className: "bg-emerald-100 text-emerald-700" },
    active: { label: "Active", className: "bg-emerald-100 text-emerald-700" },
    created: { label: "Pending", className: "bg-gray-100 text-gray-700" },
    failed: { label: "Failed", className: "bg-red-100 text-red-700" },
    refunded: { label: "Refunded", className: "bg-amber-100 text-amber-700" },
    expired: { label: "Expired", className: "bg-amber-100 text-amber-700" },
    cancelled: { label: "Cancelled", className: "bg-red-100 text-red-700" },
    none: { label: "No plan", className: "bg-gray-100 text-gray-500" },
};

export function StatusBadge({ status }: { status: OrderStatus | SubscriberStatus }) {
    const { label, className } = STATUS_STYLES[status];
    return <span className={`rounded px-2 py-1 text-xs font-medium ${className}`}>{label}</span>;
}
