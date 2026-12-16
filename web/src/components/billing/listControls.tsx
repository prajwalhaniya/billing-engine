import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import type { AppSummary } from "@/lib/types";
import { apiGet } from "@/services";

export const ALL = "all";

export function useApps(): AppSummary[] {
    const [apps, setApps] = useState<AppSummary[]>([]);
    useEffect(() => {
        apiGet<{ apps: AppSummary[] }>("/apps").then((response) => setApps(response.apps));
    }, []);
    return apps;
}

export function AppFilter({ apps, value, onChange }: { apps: AppSummary[]; value: string; onChange: (appId: string) => void }) {
    return (
        <select className="h-9 rounded-md border bg-white px-2 text-sm" value={value} onChange={(event) => onChange(event.target.value)}>
            <option value={ALL}>All apps</option>
            {apps.map((app) => (
                <option key={app.id} value={app.id}>
                    {app.name}
                </option>
            ))}
        </select>
    );
}

export function Pagination({ page, totalPages, onChange }: { page: number; totalPages: number; onChange: (page: number) => void }) {
    if (totalPages <= 1) {
        return null;
    }
    return (
        <div className="flex items-center justify-end gap-2 pt-4 text-sm">
            <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => onChange(page - 1)}>
                Previous
            </Button>
            <span>
                Page {page} of {totalPages}
            </span>
            <Button variant="outline" size="sm" disabled={page >= totalPages} onClick={() => onChange(page + 1)}>
                Next
            </Button>
        </div>
    );
}
