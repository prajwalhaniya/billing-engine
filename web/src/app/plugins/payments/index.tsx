import { useEffect, useState } from "react";
import { ALL, AppFilter, Pagination, useApps } from "@/components/billing/listControls";
import { StatusBadge } from "@/components/billing/statusBadge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { formatDate, formatMoney } from "@/lib/money";
import type { OrderStatus, Page, Payment } from "@/lib/types";
import { apiGet } from "@/services";

const STATUS_FILTERS: { value: OrderStatus | typeof ALL; label: string }[] = [
    { value: ALL, label: "All statuses" },
    { value: "paid", label: "Paid" },
    { value: "failed", label: "Failed" },
    { value: "refunded", label: "Refunded" },
    { value: "created", label: "Pending" },
];

export default function PaymentsPage() {
    const apps = useApps();
    const [appId, setAppId] = useState(ALL);
    const [status, setStatus] = useState<string>(ALL);
    const [page, setPage] = useState(1);
    const [payments, setPayments] = useState<Page<Payment> | null>(null);

    useEffect(() => {
        apiGet<Page<Payment>>("/payments", {
            page,
            appId: appId === ALL ? undefined : appId,
            status: status === ALL ? undefined : status,
        }).then(setPayments);
    }, [appId, status, page]);

    const changeFilter = (apply: () => void) => {
        apply();
        setPage(1);
    };

    return (
        <div className="space-y-6">
            <div>
                <h1 className="text-2xl font-bold">Payments</h1>
                <p className="text-sm text-muted-foreground">Every payment across all of your apps</p>
            </div>

            <Card>
                <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3">
                    <CardTitle>{payments ? `${payments.total} payments` : "Payments"}</CardTitle>
                    <div className="flex gap-2">
                        <AppFilter apps={apps} value={appId} onChange={(value) => changeFilter(() => setAppId(value))} />
                        <select className="h-9 rounded-md border bg-white px-2 text-sm" value={status} onChange={(event) => changeFilter(() => setStatus(event.target.value))}>
                            {STATUS_FILTERS.map((filter) => (
                                <option key={filter.value} value={filter.value}>
                                    {filter.label}
                                </option>
                            ))}
                        </select>
                    </div>
                </CardHeader>
                <CardContent>
                    <Table>
                        <TableHeader>
                            <TableRow>
                                <TableHead>Subscriber</TableHead>
                                <TableHead>App</TableHead>
                                <TableHead>Plan</TableHead>
                                <TableHead>Status</TableHead>
                                <TableHead className="text-right">Amount</TableHead>
                                <TableHead>Date</TableHead>
                                <TableHead>Payment ID</TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {payments?.data.map((payment) => (
                                <TableRow key={payment.orderId}>
                                    <TableCell>
                                        <p className="font-medium">{payment.subscriberName ?? "—"}</p>
                                        <p className="text-xs text-muted-foreground">{payment.subscriberEmail}</p>
                                    </TableCell>
                                    <TableCell>{payment.appName}</TableCell>
                                    <TableCell>{payment.planName ?? "Deleted plan"}</TableCell>
                                    <TableCell>
                                        <StatusBadge status={payment.status} />
                                    </TableCell>
                                    <TableCell className="text-right">{formatMoney(payment.amountMinor, payment.currency)}</TableCell>
                                    <TableCell>{formatDate(payment.paidAt ?? payment.createdAt)}</TableCell>
                                    <TableCell className="font-mono text-xs">{payment.providerPaymentId ?? "—"}</TableCell>
                                </TableRow>
                            ))}
                        </TableBody>
                    </Table>
                    {payments?.data.length === 0 && <p className="py-6 text-center text-sm text-muted-foreground">No payments match these filters.</p>}
                    {payments && <Pagination page={payments.page} totalPages={payments.totalPages} onChange={setPage} />}
                </CardContent>
            </Card>
        </div>
    );
}
