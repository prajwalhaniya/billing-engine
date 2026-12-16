import { useEffect, useState } from "react";
import { createBrowserRouter, Navigate, Outlet } from "react-router";
import { Home } from "lucide-react";
import Layout from "@/app/dashboard";
import { LoginPage } from "@/app/login";
import AppsManager from "@/app/plugins/apps";
import CustomersPage from "@/app/plugins/customers";
import InvoiceBuilder from "@/app/plugins/invoices";
import Overview from "@/app/plugins/overview";
import PaymentsPage from "@/app/plugins/payments";
import Loader from "@/components/loader";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import type { Session } from "@/lib/types";
import { fetchSession } from "@/services";

function GlobalErrorBoundary() {
    return (
        <div className="flex min-h-[50vh] items-center justify-center p-4">
            <Card className="max-w-md shadow-lg">
                <CardHeader>
                    <CardTitle className="text-xl">Something went wrong</CardTitle>
                </CardHeader>
                <CardContent>
                    <p className="text-muted-foreground">This page failed to load. Go back and try again.</p>
                </CardContent>
                <CardFooter>
                    <Button asChild>
                        <a href="/">
                            <Home className="mr-2 h-4 w-4" />
                            Back to home
                        </a>
                    </Button>
                </CardFooter>
            </Card>
        </div>
    );
}

function RequireSession() {
    const [session, setSession] = useState<Session | null>(null);

    useEffect(() => {
        fetchSession<Session>()
            .then(setSession)
            .catch(() => setSession({ authenticated: false, needsSetup: false, username: null }));
    }, []);

    if (!session) {
        return <Loader />;
    }
    return session.authenticated ? <Outlet /> : <Navigate to="/login" replace />;
}

const router = createBrowserRouter([
    { path: "/login", element: <LoginPage /> },
    {
        element: <RequireSession />,
        children: [
            {
                path: "/",
                element: <Layout />,
                errorElement: <GlobalErrorBoundary />,
                children: [
                    { index: true, element: <Navigate to="/overview" replace /> },
                    { path: "overview", element: <Overview /> },
                    { path: "apps", element: <AppsManager /> },
                    { path: "payments", element: <PaymentsPage /> },
                    { path: "customers", element: <CustomersPage /> },
                    { path: "invoice", element: <InvoiceBuilder /> },
                    { path: "*", element: <Navigate to="/overview" replace /> },
                ],
            },
        ],
    },
]);

export default router;
