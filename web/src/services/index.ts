import axios, { isAxiosError } from "axios";
import { toast } from "@/hooks/use-toast";

const PUBLIC_ROUTES = ["/login"];

const api = axios.create({ baseURL: "/dashboard/api" });

api.interceptors.response.use(undefined, (error) => {
    const isSessionExpired = isAxiosError(error) && error.response?.status === 401;
    if (isSessionExpired && !PUBLIC_ROUTES.includes(window.location.pathname)) {
        window.location.assign("/login");
    }
    return Promise.reject(error);
});

export function errorMessage(error: unknown): string {
    if (isAxiosError(error)) {
        return error.response?.data?.error?.message ?? error.message;
    }
    return error instanceof Error ? error.message : String(error);
}

function reportError(error: unknown): never {
    toast({ variant: "destructive", title: "Something went wrong", description: errorMessage(error) });
    throw error;
}

export function ignoreReportedError() {
    // The api* helpers already showed the failure in a toast.
}

export async function apiGet<T>(path: string, params?: Record<string, unknown>): Promise<T> {
    return (await api.get<T>(path, { params }).catch(reportError)).data;
}

export async function apiPost<T>(path: string, body?: unknown): Promise<T> {
    return (await api.post<T>(path, body).catch(reportError)).data;
}

export async function apiPut<T>(path: string, body: unknown): Promise<T> {
    return (await api.put<T>(path, body).catch(reportError)).data;
}

export async function apiPatch<T>(path: string, body: unknown): Promise<T> {
    return (await api.patch<T>(path, body).catch(reportError)).data;
}

export async function apiDelete(path: string): Promise<void> {
    await api.delete(path).catch(reportError);
}

export async function fetchSession<T>(): Promise<T> {
    return (await api.get<T>("/auth/session")).data;
}
