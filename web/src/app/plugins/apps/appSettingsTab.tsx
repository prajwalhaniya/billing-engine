import { useState } from "react";
import { Archive, Save } from "lucide-react";
import {
    AlertDialog,
    AlertDialogAction,
    AlertDialogCancel,
    AlertDialogContent,
    AlertDialogDescription,
    AlertDialogFooter,
    AlertDialogHeader,
    AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { useToast } from "@/hooks/use-toast";
import type { AppDetails } from "@/lib/types";
import { apiDelete, apiPatch } from "@/services";
import { LabeledInput } from "@/components/billing/labeledInput";

export function AppSettingsTab({ app, onSaved, onArchived }: { app: AppDetails; onSaved: () => void; onArchived: () => void }) {
    const { toast } = useToast();
    const [form, setForm] = useState({
        name: app.name,
        domain: app.domain,
        callbackUrl: app.callbackUrl ?? "",
        pricingHeadline: app.pricingHeadline ?? "",
        pricingSubtitle: app.pricingSubtitle ?? "",
    });
    const [isArchiveDialogOpen, setIsArchiveDialogOpen] = useState(false);

    const save = async () => {
        await apiPatch(`/apps/${app.id}`, form);
        toast({ title: "App saved" });
        onSaved();
    };

    const archive = async () => {
        await apiDelete(`/apps/${app.id}`);
        setIsArchiveDialogOpen(false);
        onArchived();
    };

    return (
        <div className="max-w-xl space-y-4">
            <LabeledInput label="App name" value={form.name} onChange={(name) => setForm({ ...form, name })} />
            <LabeledInput label="Domain" value={form.domain} onChange={(domain) => setForm({ ...form, domain })} />
            <LabeledInput
                label="Callback URL"
                placeholder="https://example.com/billing-events"
                value={form.callbackUrl}
                onChange={(callbackUrl) => setForm({ ...form, callbackUrl })}
            />
            <div className="space-y-4 pt-4">
                <div>
                    <h3 className="font-semibold">Pricing page</h3>
                    <p className="text-sm text-muted-foreground">The text above the plan cards. Leave empty to use the defaults.</p>
                </div>
                <LabeledInput label="Headline" placeholder={app.name} value={form.pricingHeadline} onChange={(pricingHeadline) => setForm({ ...form, pricingHeadline })} />
                <LabeledInput
                    label="Subtitle"
                    placeholder="Choose the plan that fits you."
                    value={form.pricingSubtitle}
                    onChange={(pricingSubtitle) => setForm({ ...form, pricingSubtitle })}
                />
            </div>
            <div className="flex gap-2">
                <Button onClick={save}>
                    <Save className="mr-2 h-4 w-4" />
                    Save changes
                </Button>
                <Button variant="outline" className="text-red-600" onClick={() => setIsArchiveDialogOpen(true)}>
                    <Archive className="mr-2 h-4 w-4" />
                    Archive app
                </Button>
            </div>

            <AlertDialog open={isArchiveDialogOpen} onOpenChange={setIsArchiveDialogOpen}>
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>Archive {app.name}?</AlertDialogTitle>
                        <AlertDialogDescription>
                            Its pricing page stops working and its API key is revoked. Past payments stay in your reports.
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel>Cancel</AlertDialogCancel>
                        <AlertDialogAction className="bg-red-600 hover:bg-red-700" onClick={archive}>
                            Archive app
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        </div>
    );
}
