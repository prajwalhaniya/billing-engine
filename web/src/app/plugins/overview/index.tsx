import { useEffect, useState } from "react";
import { Link } from "react-router";
import { CreditCard, IndianRupee, Users, Wallet } from "lucide-react";
import { StatusBadge } from "@/components/billing/statusBadge";
import Loader from "@/components/loader";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { formatDate, formatMoney, formatMoneyTotals } from "@/lib/money";
import type { Overview } from "@/lib/types";
import { apiGet } from "@/services";

export default function OverviewPage() {
    const [overview, setOverview] = useState<Overview | null>(null);

    useEffect(() => {
        apiGet<Overview>("/overview").then(setOverview);
    }, []);

    if (!overview) {
        return <Loader />;
    }

    const metrics = [
        { title: "Revenue, last 30 days", value: formatMoneyTotals(overview.last30DaysVolume), icon: IndianRupee },
        { title: "Lifetime revenue", value: formatMoneyTotals(overview.lifetimeVolume), icon: Wallet },
        { title: "Paid payments", value: overview.paidPayments.toLocaleString("en-IN"), icon: CreditCard },
        { title: "Active subscriptions", value: overview.activeSubscriptions.toLocaleString("en-IN"), icon: Users },
    ];

    return (
        <div className="space-y-8">
            <h2 className="text-3xl font-semibold tracking-tight">Overview</h2>

            <div className="grid gap-6 md:grid-cols-2 xl:grid-cols-4">
                {metrics.map((metric) => (
                    <Card key={metric.title} className="rounded-2xl">
                        <CardHeader className="flex flex-row items-center justify-between pb-2">
                            <CardDescription>{metric.title}</CardDescription>
                            <metric.icon className="h-4 w-4 text-muted-foreground" />
                        </CardHeader>
                        <CardContent className="text-2xl font-semibold">{metric.value}</CardContent>
                    </Card>
                ))}
            </div>

            <div className="grid gap-6 lg:grid-cols-2">
                <Card className="rounded-2xl">
                    <CardHeader>
                        <CardTitle className="text-base">Revenue by app</CardTitle>
                    </CardHeader>
                    <CardContent>
                        {overview.revenueByApp.length === 0 ? (
                            <EmptyState />
                        ) : (
                            <Table>
                                <TableHeader>
                                    <TableRow>
                                        <TableHead>App</TableHead>
                                        <TableHead className="text-right">Payments</TableHead>
                                        <TableHead className="text-right">Revenue</TableHead>
                                    </TableRow>
                                </TableHeader>
                                <TableBody>
                                    {overview.revenueByApp.map((row) => (
                                        <TableRow key={`${row.appId}-${row.currency}`}>
                                            <TableCell className="font-medium">{row.appName}</TableCell>
                                            <TableCell className="text-right">{row.payments}</TableCell>
                                            <TableCell className="text-right">{formatMoney(row.amountMinor, row.currency)}</TableCell>
                                        </TableRow>
                                    ))}
                                </TableBody>
                            </Table>
                        )}
                    </CardContent>
                </Card>

                <Card className="rounded-2xl">
                    <CardHeader className="flex flex-row items-center justify-between">
                        <CardTitle className="text-base">Recent payments</CardTitle>
                        <Link to="/payments" className="text-sm text-blue-600 hover:underline">
                            View all
                        </Link>
                    </CardHeader>
                    <CardContent className="space-y-3">
                        {overview.recentPayments.length === 0 && <EmptyState />}
                        {overview.recentPayments.map((payment) => (
                            <div key={payment.orderId} className="flex items-center justify-between rounded-xl border p-3">
                                <div>
                                    <p className="font-medium">{payment.subscriberEmail ?? "Unknown subscriber"}</p>
                                    <p className="text-sm text-muted-foreground">
                                        {payment.appName} · {payment.planName ?? "Deleted plan"} · {formatDate(payment.paidAt ?? payment.createdAt)}
                                    </p>
                                </div>
                                <div className="space-y-1 text-right">
                                    <p className="font-medium">{formatMoney(payment.amountMinor, payment.currency)}</p>
                                    <StatusBadge status={payment.status} />
                                </div>
                            </div>
                        ))}
                    </CardContent>
                </Card>
            </div>
        </div>
    );
}

function EmptyState() {
    return (
        <p className="text-sm text-muted-foreground">
            No payments yet. Create an app and a plan in <Link to="/apps" className="text-blue-600 hover:underline">Apps</Link>, then share its pricing page.
        </p>
    );
}
