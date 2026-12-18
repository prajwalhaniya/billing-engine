import { useCallback, useEffect, useState } from "react";
import { Search } from "lucide-react";
import { ALL, AppFilter, Pagination, useApps } from "@/components/billing/listControls";
import { StatusBadge } from "@/components/billing/statusBadge";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { formatDate } from "@/lib/money";
import type { Page, SubscriberRow } from "@/lib/types";
import { apiGet } from "@/services";
import { SubscriberSheet } from "./subscriberSheet";

const SEARCH_DELAY_MS = 300;

export default function SubscribersPage() {
    const apps = useApps();
    const [appId, setAppId] = useState(ALL);
    const [searchText, setSearchText] = useState("");
    const [search, setSearch] = useState("");
    const [page, setPage] = useState(1);
    const [subscribers, setSubscribers] = useState<Page<SubscriberRow> | null>(null);
    const [openSubscriberId, setOpenSubscriberId] = useState<string | null>(null);

    useEffect(() => {
        const timer = setTimeout(() => {
            setSearch(searchText.trim());
            setPage(1);
        }, SEARCH_DELAY_MS);
        return () => clearTimeout(timer);
    }, [searchText]);

    const loadSubscribers = useCallback(async () => {
        const filters = { page, appId: appId === ALL ? undefined : appId, search: search || undefined };
        setSubscribers(await apiGet<Page<SubscriberRow>>("/subscribers", filters));
    }, [appId, page, search]);

    useEffect(() => {
        loadSubscribers();
    }, [loadSubscribers]);

    return (
        <div className="space-y-6">
            <div>
                <h1 className="text-2xl font-bold">Subscribers</h1>
                <p className="text-sm text-muted-foreground">The users of each app, and the plan each one has access to</p>
            </div>

            <Card>
                <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3">
                    <CardTitle>{subscribers ? `${subscribers.total} subscribers` : "Subscribers"}</CardTitle>
                    <div className="flex flex-wrap items-center gap-2">
                        <div className="relative">
                            <Search className="absolute left-2 top-2.5 h-4 w-4 text-muted-foreground" />
                            <Input
                                className="h-9 w-64 pl-8"
                                placeholder="Email, name or user ID"
                                value={searchText}
                                onChange={(event) => setSearchText(event.target.value)}
                            />
                        </div>
                        <AppFilter
                            apps={apps}
                            value={appId}
                            onChange={(value) => {
                                setAppId(value);
                                setPage(1);
                            }}
                        />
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
                                <TableHead>Access until</TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {subscribers?.data.map((subscriber) => (
                                <TableRow
                                    key={subscriber.subscriberId}
                                    className="cursor-pointer"
                                    onClick={() => setOpenSubscriberId(subscriber.subscriberId)}
                                >
                                    <TableCell>
                                        <p className="font-medium">{subscriber.name ?? subscriber.email}</p>
                                        <p className="text-xs text-muted-foreground">
                                            {subscriber.email}
                                            {subscriber.externalId && ` · ${subscriber.externalId}`}
                                        </p>
                                    </TableCell>
                                    <TableCell>{subscriber.appName}</TableCell>
                                    <TableCell>
                                        {subscriber.planName ? (
                                            <Badge variant="secondary">
                                                {subscriber.planName}
                                                {subscriber.source === "manual" && " · granted"}
                                            </Badge>
                                        ) : (
                                            "—"
                                        )}
                                    </TableCell>
                                    <TableCell>
                                        <StatusBadge status={subscriber.status} />
                                    </TableCell>
                                    <TableCell>{formatDate(subscriber.currentPeriodEnd)}</TableCell>
                                </TableRow>
                            ))}
                        </TableBody>
                    </Table>
                    {subscribers?.data.length === 0 && (
                        <p className="py-6 text-center text-sm text-muted-foreground">
                            {search ? "No subscriber matches this search." : "No subscribers yet."}
                        </p>
                    )}
                    {subscribers && <Pagination page={subscribers.page} totalPages={subscribers.totalPages} onChange={setPage} />}
                </CardContent>
            </Card>

            <SubscriberSheet subscriberId={openSubscriberId} onClose={() => setOpenSubscriberId(null)} onChanged={loadSubscribers} />
        </div>
    );
}
