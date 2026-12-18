import { useCallback, useEffect, useState } from "react";
import type { Page } from "@/lib/types";
import { apiGet } from "@/services";

export function useNumberedPage<T>(path: string | null, limit: number) {
    const [pageNumber, setPageNumber] = useState(1);
    const [page, setPage] = useState<Page<T> | null>(null);

    useEffect(() => {
        setPageNumber(1);
        setPage(null);
    }, [path]);

    const reload = useCallback(async () => {
        if (path) {
            setPage(await apiGet<Page<T>>(path, { page: pageNumber, limit }));
        }
    }, [path, pageNumber, limit]);

    useEffect(() => {
        reload();
    }, [reload]);

    return { page, setPageNumber, reload };
}
