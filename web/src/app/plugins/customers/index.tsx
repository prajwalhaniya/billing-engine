import { useEffect, useState } from "react";
import { ALL, AppFilter, Pagination, useApps } from "@/components/billing/listControls";
import { StatusBadge } from "@/components/billing/statusBadge";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { formatDate, formatMoney } from "@/lib/money";
import type { Page, Subscriber } from "@/lib/types";
import { apiGet } from "@/services";

export default function CustomersPage() {
    const apps = useApps();
    const [appId, setAppId] = useState(ALL);
    const [page, setPage] = useState(1);
    const [subscribers, setSubscribers] = useState<Page<Subscriber> | null>(null);

    useEffect(() => {
        apiGet<Page<Subscriber>>("/customers", { page, appId: appId === ALL ? undefined : appId }).then(setSubscribers);
    }, [appId, page]);

    return (
        <div className="space-y-6">
            <div>
                <h1 className="text-2xl font-bold">Customers</h1>
                <p className="text-sm text-muted-foreground">People who have paid for your products</p>
            </div>

            <Card>
                <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3">
                    <CardTitle>{subscribers ? `${subscribers.total} customers` : "Customers"}</CardTitle>
                    <AppFilter
                        apps={apps}
                        value={appId}
                        onChange={(value) => {
                            setAppId(value);
                            setPage(1);
                        }}
                    />
                </CardHeader>
                <CardContent>
                    <Table>
                        <TableHeader>
                            <TableRow>
                                <TableHead>Customer</TableHead>
                                <TableHead>App</TableHead>
                                <TableHead>Plan</TableHead>
                                <TableHead>Status</TableHead>
                                <TableHead className="text-right">Price</TableHead>
                                <TableHead>Access until</TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {subscribers?.data.map((subscriber) => (
                                <TableRow key={subscriber.customerId}>
                                    <TableCell>
                                        <p className="font-medium">{subscriber.name ?? "—"}</p>
                                        <p className="text-xs text-muted-foreground">{subscriber.email}</p>
                                    </TableCell>
                                    <TableCell>{subscriber.appName}</TableCell>
                                    <TableCell>
                                        <Badge variant="secondary">
                                            {subscriber.planName} · {subscriber.billingInterval}
                                        </Badge>
                                    </TableCell>
                                    <TableCell>
                                        <StatusBadge status={subscriber.status} />
                                    </TableCell>
                                    <TableCell className="text-right">{formatMoney(subscriber.amountMinor, subscriber.currency)}</TableCell>
                                    <TableCell>{formatDate(subscriber.currentPeriodEnd)}</TableCell>
                                </TableRow>
                            ))}
                        </TableBody>
                    </Table>
                    {subscribers?.data.length === 0 && <p className="py-6 text-center text-sm text-muted-foreground">No customers yet.</p>}
                    {subscribers && <Pagination page={subscribers.page} totalPages={subscribers.totalPages} onChange={setPage} />}
                </CardContent>
            </Card>
        </div>
    );
}
