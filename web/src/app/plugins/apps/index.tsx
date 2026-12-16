import { useCallback, useEffect, useState } from "react";
import { Plus, Save } from "lucide-react";
import { LabeledInput } from "@/components/billing/labeledInput";
import Loader from "@/components/loader";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import type { AppDetails, AppSummary } from "@/lib/types";
import { apiGet, apiPost } from "@/services";
import { AppSettingsTab } from "./appSettingsTab";
import { IntegrationTab } from "./integrationTab";
import { PlansTab } from "./plansTab";

const EMPTY_APP_FORM = { name: "", domain: "", callbackUrl: "" };

export default function AppsManager() {
    const [apps, setApps] = useState<AppSummary[] | null>(null);
    const [selectedAppId, setSelectedAppId] = useState<string | null>(null);
    const [isCreating, setIsCreating] = useState(false);
    const [newApp, setNewApp] = useState(EMPTY_APP_FORM);

    const loadApps = useCallback(async () => {
        const response = await apiGet<{ apps: AppSummary[] }>("/apps");
        setApps(response.apps);
        return response.apps;
    }, []);

    useEffect(() => {
        loadApps();
    }, [loadApps]);

    const createApp = async () => {
        if (!newApp.name || !newApp.domain) {
            return;
        }
        const created = await apiPost<AppDetails>("/apps", newApp);
        setNewApp(EMPTY_APP_FORM);
        setIsCreating(false);
        await loadApps();
        setSelectedAppId(created.id);
    };

    const onAppArchived = async () => {
        setSelectedAppId(null);
        await loadApps();
    };

    if (!apps) {
        return <Loader />;
    }

    return (
        <div className="space-y-6">
            <div className="flex items-center justify-between">
                <div>
                    <h1 className="text-3xl font-bold">Apps</h1>
                    <p className="text-sm text-muted-foreground">Each app has its own plans, API key and pricing page.</p>
                </div>
                <Button onClick={() => setIsCreating(true)}>
                    <Plus className="mr-2 h-4 w-4" />
                    New app
                </Button>
            </div>

            {isCreating && (
                <Card>
                    <CardContent className="grid grid-cols-1 items-end gap-4 p-6 md:grid-cols-4">
                        <LabeledInput label="App name" placeholder="LinkiFyi" value={newApp.name} onChange={(name) => setNewApp({ ...newApp, name })} />
                        <LabeledInput label="Domain" placeholder="https://example.com" value={newApp.domain} onChange={(domain) => setNewApp({ ...newApp, domain })} />
                        <LabeledInput
                            label="Callback URL (optional)"
                            placeholder="https://example.com/billing-events"
                            value={newApp.callbackUrl}
                            onChange={(callbackUrl) => setNewApp({ ...newApp, callbackUrl })}
                        />
                        <div className="flex gap-2">
                            <Button onClick={createApp}>
                                <Save className="mr-2 h-4 w-4" />
                                Create app
                            </Button>
                            <Button variant="ghost" onClick={() => setIsCreating(false)}>
                                Cancel
                            </Button>
                        </div>
                    </CardContent>
                </Card>
            )}

            {apps.length === 0 && !isCreating && <p className="text-sm text-muted-foreground">No apps yet. Create one to start taking payments.</p>}

            <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
                {apps.map((app) => (
                    <Card
                        key={app.id}
                        onClick={() => setSelectedAppId(app.id)}
                        className={`cursor-pointer transition hover:shadow-md ${selectedAppId === app.id ? "border-2 border-blue-600" : ""}`}
                    >
                        <CardHeader>
                            <CardTitle>{app.name}</CardTitle>
                        </CardHeader>
                        <CardContent className="text-sm text-muted-foreground">{app.domain}</CardContent>
                    </Card>
                ))}
            </div>

            {selectedAppId && <AppWorkspace key={selectedAppId} appId={selectedAppId} onAppChanged={loadApps} onAppArchived={onAppArchived} />}
        </div>
    );
}

function AppWorkspace({ appId, onAppChanged, onAppArchived }: { appId: string; onAppChanged: () => void; onAppArchived: () => void }) {
    const [app, setApp] = useState<AppDetails | null>(null);

    const loadApp = useCallback(async () => {
        setApp(await apiGet<AppDetails>(`/apps/${appId}`));
    }, [appId]);

    useEffect(() => {
        loadApp();
    }, [loadApp]);

    if (!app) {
        return <Loader />;
    }

    return (
        <Card>
            <CardHeader>
                <CardTitle>{app.name}</CardTitle>
            </CardHeader>
            <CardContent>
                <Tabs defaultValue="plans">
                    <TabsList>
                        <TabsTrigger value="plans">Plans</TabsTrigger>
                        <TabsTrigger value="integration">Integrate</TabsTrigger>
                        <TabsTrigger value="settings">Settings</TabsTrigger>
                    </TabsList>
                    <TabsContent value="plans" className="pt-6">
                        <PlansTab appId={app.id} />
                    </TabsContent>
                    <TabsContent value="integration" className="pt-6">
                        <IntegrationTab app={app} onKeyRotated={loadApp} />
                    </TabsContent>
                    <TabsContent value="settings" className="pt-6">
                        <AppSettingsTab
                            app={app}
                            onSaved={async () => {
                                await loadApp();
                                onAppChanged();
                            }}
                            onArchived={onAppArchived}
                        />
                    </TabsContent>
                </Tabs>
            </CardContent>
        </Card>
    );
}
