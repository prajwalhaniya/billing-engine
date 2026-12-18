import { useEffect, useState } from "react";
import Loader from "@/components/loader";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/hooks/use-toast";
import type { InvoiceSettings } from "@/lib/types";
import { apiGet, apiPut } from "@/services";
import InvoicePreview from "./invoicePreview";

type TextField = Exclude<keyof InvoiceSettings, "footerNote">;

const EMPTY_SETTINGS: InvoiceSettings = {
    businessName: null,
    businessEmail: null,
    businessPhone: null,
    businessWebsite: null,
    addressLine1: null,
    addressLine2: null,
    city: null,
    state: null,
    country: null,
    postalCode: null,
    taxName: null,
    taxNumber: null,
    footerNote: "This is a system generated invoice.",
};

const SECTIONS: { title: string; fields: { key: TextField; placeholder: string }[] }[] = [
    {
        title: "Business details",
        fields: [
            { key: "businessName", placeholder: "Business name" },
            { key: "businessEmail", placeholder: "Business email" },
            { key: "businessPhone", placeholder: "Business phone" },
            { key: "businessWebsite", placeholder: "Business website" },
        ],
    },
    {
        title: "Business address",
        fields: [
            { key: "addressLine1", placeholder: "Address line 1" },
            { key: "addressLine2", placeholder: "Address line 2" },
            { key: "city", placeholder: "City" },
            { key: "state", placeholder: "State" },
            { key: "country", placeholder: "Country" },
            { key: "postalCode", placeholder: "Postal code" },
        ],
    },
    {
        title: "Tax information",
        fields: [
            { key: "taxName", placeholder: "Tax name, e.g. GSTIN" },
            { key: "taxNumber", placeholder: "Tax number" },
        ],
    },
];

export default function InvoiceBuilder() {
    const { toast } = useToast();
    const [settings, setSettings] = useState<InvoiceSettings | null>(null);
    const [savedSettings, setSavedSettings] = useState<InvoiceSettings | null>(null);
    const [isSaving, setIsSaving] = useState(false);

    useEffect(() => {
        apiGet<{ settings: InvoiceSettings | null }>("/invoice-settings").then((response) => {
            const loaded = response.settings ?? EMPTY_SETTINGS;
            setSettings(loaded);
            setSavedSettings(loaded);
        });
    }, []);

    if (!settings || !savedSettings) {
        return <Loader />;
    }

    const hasChanges = JSON.stringify(settings) !== JSON.stringify(savedSettings);
    const update = (key: keyof InvoiceSettings, value: string) => setSettings({ ...settings, [key]: value });

    const save = async () => {
        setIsSaving(true);
        try {
            const response = await apiPut<{ settings: InvoiceSettings }>("/invoice-settings", settings);
            setSettings(response.settings);
            setSavedSettings(response.settings);
            toast({ title: "Invoice settings saved" });
        } finally {
            setIsSaving(false);
        }
    };

    return (
        <div className="grid grid-cols-1 gap-8 lg:grid-cols-2">
            <Card>
                <CardHeader>
                    <CardTitle>Invoice settings</CardTitle>
                    <CardDescription>Subscribers get an invoice by email after each payment, for every app.</CardDescription>
                </CardHeader>
                <CardContent className="space-y-8">
                    {SECTIONS.map((section) => (
                        <section key={section.title} className="space-y-3">
                            <h3 className="font-semibold">{section.title}</h3>
                            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                                {section.fields.map((field) => (
                                    <Input key={field.key} placeholder={field.placeholder} value={settings[field.key] ?? ""} onChange={(event) => update(field.key, event.target.value)} />
                                ))}
                            </div>
                        </section>
                    ))}

                    <section className="space-y-2">
                        <Label htmlFor="footer-note">Footer note</Label>
                        <Textarea id="footer-note" value={settings.footerNote ?? ""} onChange={(event) => update("footerNote", event.target.value)} />
                    </section>

                    <div className="flex gap-3">
                        <Button className="flex-1" onClick={save} disabled={!hasChanges || isSaving}>
                            {isSaving ? "Saving…" : "Save settings"}
                        </Button>
                        <Button className="flex-1" variant="outline" disabled={!hasChanges} onClick={() => setSettings(savedSettings)}>
                            Discard changes
                        </Button>
                    </div>
                </CardContent>
            </Card>

            <InvoicePreview settings={settings} />
        </div>
    );
}
