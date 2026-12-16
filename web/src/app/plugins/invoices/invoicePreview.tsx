import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { InvoiceSettings } from "@/lib/types";

const SAMPLE_AMOUNT = "₹499.00";

export default function InvoicePreview({ settings }: { settings: InvoiceSettings }) {
    const cityLine = [settings.city, settings.state, settings.postalCode].filter(Boolean).join(", ");
    const hasAddress = Boolean(settings.addressLine1 || cityLine || settings.country);

    return (
        <Card>
            <CardHeader>
                <CardTitle>Invoice preview</CardTitle>
            </CardHeader>
            <CardContent>
                <div className="relative space-y-6 rounded-xl border bg-white p-8 text-sm">
                    <div className="absolute right-6 top-6 rounded-full bg-green-100 px-3 py-1 text-xs font-semibold text-green-700">PAID</div>

                    <div className="space-y-1">
                        <h2 className="text-xl font-bold text-blue-600">{settings.businessName || "Your business name"}</h2>
                        <p className="text-muted-foreground">{settings.businessEmail || "billing@example.com"}</p>
                        {settings.businessPhone && <p className="text-muted-foreground">{settings.businessPhone}</p>}
                        {settings.businessWebsite && <p className="text-muted-foreground">{settings.businessWebsite}</p>}
                    </div>

                    {hasAddress && (
                        <div className="space-y-1 text-muted-foreground">
                            {settings.addressLine1 && <p>{settings.addressLine1}</p>}
                            {settings.addressLine2 && <p>{settings.addressLine2}</p>}
                            {cityLine && <p>{cityLine}</p>}
                            {settings.country && <p>{settings.country}</p>}
                        </div>
                    )}

                    {settings.taxNumber && (
                        <p>
                            <strong>{settings.taxName || "Tax ID"}:</strong> {settings.taxNumber}
                        </p>
                    )}

                    <div className="flex justify-between text-muted-foreground">
                        <div>
                            <p className="font-semibold text-foreground">Billed to</p>
                            <p>Asha Rao</p>
                            <p>asha@example.com</p>
                        </div>
                        <div className="text-right">
                            <p>Invoice INV-1A2B3C4D</p>
                            <p>Paid on 16 Dec 2026</p>
                        </div>
                    </div>

                    <table className="w-full text-sm">
                        <thead>
                            <tr className="bg-gray-100 text-left">
                                <th className="p-2 font-medium">Description</th>
                                <th className="p-2 text-right font-medium">Amount</th>
                            </tr>
                        </thead>
                        <tbody>
                            <tr className="border-b">
                                <td className="p-2">Your app · Pro (monthly)</td>
                                <td className="p-2 text-right">{SAMPLE_AMOUNT}</td>
                            </tr>
                        </tbody>
                    </table>

                    <div className="ml-auto flex w-64 justify-between border-t pt-2 font-semibold">
                        <span>Total</span>
                        <span>{SAMPLE_AMOUNT}</span>
                    </div>

                    {settings.footerNote && <p className="border-t pt-4 text-xs text-muted-foreground">{settings.footerNote}</p>}
                </div>
            </CardContent>
        </Card>
    );
}
