import { useCallback, useEffect, useState } from "react";
import { Ban, CalendarPlus, Pencil } from "lucide-react";
import { StatusBadge } from "@/components/billing/statusBadge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useToast } from "@/hooks/use-toast";
import { formatDate, formatMoney } from "@/lib/money";
import { Pagination } from "@/components/billing/listControls";
import { useNumberedPage } from "@/components/billing/useNumberedPage";
import type { Payment, SubscriberDetail, SubscriptionChange } from "@/lib/types";
import { apiGet, apiPatch, apiPost, ignoreReportedError } from "@/services";
import { CancelDialog, EditProfileDialog, GrantDialog, type GrantRequest, type ProfileChanges } from "./subscriberDialogs";

type OpenDialog = "grant" | "cancel" | "edit" | null;

const PANEL_PAGE_SIZE = 10;

const CHANGE_LABELS: Record<SubscriptionChange["action"], string> = {
    activated: "Activated by payment",
    renewed: "Renewed by payment",
    granted: "Access granted",
    cancelled: "Cancelled",
    refunded: "Cancelled by refund",
};

export function SubscriberSheet({
    subscriberId,
    onClose,
    onChanged,
}: {
    subscriberId: string | null;
    onClose: () => void;
    onChanged: () => Promise<void>;
}) {
    const { toast } = useToast();
    const [detail, setDetail] = useState<SubscriberDetail | null>(null);
    const [openDialog, setOpenDialog] = useState<OpenDialog>(null);
    const payments = useNumberedPage<Payment>(subscriberId && `/subscribers/${subscriberId}/payments`, PANEL_PAGE_SIZE);
    const changes = useNumberedPage<SubscriptionChange>(subscriberId && `/subscribers/${subscriberId}/changes`, PANEL_PAGE_SIZE);

    const loadDetail = useCallback(async () => {
        if (subscriberId) {
            setDetail(await apiGet<SubscriberDetail>(`/subscribers/${subscriberId}`));
        }
    }, [subscriberId]);

    useEffect(() => {
        setDetail(null);
        loadDetail();
    }, [loadDetail]);

    const runAndReload = async (request: () => Promise<unknown>, successMessage: string) => {
        await request();
        setOpenDialog(null);
        toast({ title: successMessage });
        await Promise.all([loadDetail(), changes.reload(), onChanged()]);
    };

    const grant = (values: GrantRequest) =>
        runAndReload(
            () => apiPost(`/subscribers/${subscriberId}/subscription`, { ...values, note: values.note || null }),
            "Access granted",
        ).catch(ignoreReportedError);

    const cancel = (note: string) =>
        runAndReload(() => apiPost(`/subscribers/${subscriberId}/subscription/cancel`, { note: note || null }), "Subscription cancelled").catch(
            ignoreReportedError,
        );

    const saveProfile = (changes: ProfileChanges) =>
        runAndReload(() => apiPatch(`/subscribers/${subscriberId}`, changes), "Subscriber saved").catch(ignoreReportedError);

    const subscriber = detail?.subscriber;
    const subscription = detail?.subscription;

    return (
        <Sheet open={subscriberId !== null} onOpenChange={(isOpen) => !isOpen && onClose()}>
            <SheetContent className="w-full overflow-y-auto sm:max-w-xl">
                {subscriber && subscription && detail ? (
                    <div className="space-y-6">
                        <SheetHeader>
                            <SheetTitle>{subscriber.name ?? subscriber.email}</SheetTitle>
                            <SheetDescription>
                                {subscriber.email} · {subscriber.appName}
                                {subscriber.externalId && ` · user ID ${subscriber.externalId}`}
                            </SheetDescription>
                            <div>
                                <Button size="sm" variant="outline" onClick={() => setOpenDialog("edit")}>
                                    <Pencil className="mr-2 h-4 w-4" />
                                    Edit details
                                </Button>
                            </div>
                        </SheetHeader>

                        <Card>
                            <CardHeader className="flex flex-row items-center justify-between space-y-0">
                                <CardTitle className="text-base">Subscription</CardTitle>
                                <StatusBadge status={subscription.status} />
                            </CardHeader>
                            <CardContent className="space-y-4">
                                {subscription.status === "none" ? (
                                    <p className="text-sm text-muted-foreground">This subscriber has no plan.</p>
                                ) : (
                                    <dl className="grid grid-cols-2 gap-2 text-sm">
                                        <dt className="text-muted-foreground">Plan</dt>
                                        <dd>{subscription.planName}</dd>
                                        <dt className="text-muted-foreground">Access until</dt>
                                        <dd>{formatDate(subscription.currentPeriodEnd)}</dd>
                                        <dt className="text-muted-foreground">Started</dt>
                                        <dd>{formatDate(subscription.currentPeriodStart)}</dd>
                                        <dt className="text-muted-foreground">Source</dt>
                                        <dd>{subscription.source === "manual" ? "Granted without payment" : "Payment"}</dd>
                                    </dl>
                                )}
                                <div className="flex flex-wrap gap-2">
                                    <Button size="sm" onClick={() => setOpenDialog("grant")}>
                                        <CalendarPlus className="mr-2 h-4 w-4" />
                                        Grant or extend access
                                    </Button>
                                    {subscription.status === "active" && (
                                        <Button size="sm" variant="outline" onClick={() => setOpenDialog("cancel")}>
                                            <Ban className="mr-2 h-4 w-4 text-red-500" />
                                            Cancel subscription
                                        </Button>
                                    )}
                                </div>
                            </CardContent>
                        </Card>

                        <Card>
                            <CardHeader>
                                <CardTitle className="text-base">Payments</CardTitle>
                            </CardHeader>
                            <CardContent>
                                {payments.page?.total === 0 ? (
                                    <p className="text-sm text-muted-foreground">No payments.</p>
                                ) : (
                                    <Table>
                                        <TableHeader>
                                            <TableRow>
                                                <TableHead>Date</TableHead>
                                                <TableHead>Plan</TableHead>
                                                <TableHead>Status</TableHead>
                                                <TableHead className="text-right">Amount</TableHead>
                                            </TableRow>
                                        </TableHeader>
                                        <TableBody>
                                            {payments.page?.data.map((payment) => (
                                                <TableRow key={payment.orderId}>
                                                    <TableCell>{formatDate(payment.paidAt ?? payment.createdAt)}</TableCell>
                                                    <TableCell>{payment.planName ?? "—"}</TableCell>
                                                    <TableCell>
                                                        <StatusBadge status={payment.status} />
                                                    </TableCell>
                                                    <TableCell className="text-right">{formatMoney(payment.amountMinor, payment.currency)}</TableCell>
                                                </TableRow>
                                            ))}
                                        </TableBody>
                                    </Table>
                                )}
                                {payments.page && (
                                    <Pagination page={payments.page.page} totalPages={payments.page.totalPages} onChange={payments.setPageNumber} />
                                )}
                            </CardContent>
                        </Card>

                        <Card>
                            <CardHeader>
                                <CardTitle className="text-base">History</CardTitle>
                            </CardHeader>
                            <CardContent>
                                {changes.page?.total === 0 ? (
                                    <p className="text-sm text-muted-foreground">No changes yet.</p>
                                ) : (
                                    <ol className="space-y-3 text-sm">
                                        {changes.page?.data.map((change, index) => (
                                            <li key={index} className="border-l-2 pl-3">
                                                <p className="font-medium">{CHANGE_LABELS[change.action]}</p>
                                                <p className="text-xs text-muted-foreground">
                                                    {formatDate(change.createdAt)} · by {change.actorName ?? change.actor} · access until{" "}
                                                    {formatDate(change.currentPeriodEnd)}
                                                </p>
                                                {change.note && <p className="mt-1">{change.note}</p>}
                                            </li>
                                        ))}
                                    </ol>
                                )}
                                {changes.page && (
                                    <Pagination page={changes.page.page} totalPages={changes.page.totalPages} onChange={changes.setPageNumber} />
                                )}
                            </CardContent>
                        </Card>

                        <GrantDialog
                            open={openDialog === "grant"}
                            onClose={() => setOpenDialog(null)}
                            onSubmit={grant}
                            appId={subscriber.appId}
                            subscription={subscription}
                        />
                        <CancelDialog open={openDialog === "cancel"} onClose={() => setOpenDialog(null)} onSubmit={cancel} planName={subscription.planName} />
                        <EditProfileDialog open={openDialog === "edit"} onClose={() => setOpenDialog(null)} onSubmit={saveProfile} subscriber={subscriber} />
                    </div>
                ) : (
                    <SheetHeader>
                        <SheetTitle>Loading…</SheetTitle>
                        <SheetDescription>Reading the subscriber.</SheetDescription>
                    </SheetHeader>
                )}
            </SheetContent>
        </Sheet>
    );
}
