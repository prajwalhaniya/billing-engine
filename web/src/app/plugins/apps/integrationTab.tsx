import { useState, type ReactNode } from "react";
import { ExternalLink, KeyRound } from "lucide-react";
import { CopyField } from "@/components/billing/copyField";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { formatDate } from "@/lib/money";
import type { AppDetails } from "@/lib/types";
import { apiPost } from "@/services";

export function IntegrationTab({ app, onKeyRotated }: { app: AppDetails; onKeyRotated: () => void }) {
    const [newApiKey, setNewApiKey] = useState<string | null>(null);
    const [isRotating, setIsRotating] = useState(false);
    const apiBase = app.pricingPageUrl.replace(/\/pay\/.*$/, "");

    const rotateKey = async () => {
        const replacesKey = app.apiKey !== null;
        if (replacesKey && !window.confirm("The current key stops working immediately. Create a new key?")) {
            return;
        }
        setIsRotating(true);
        try {
            const response = await apiPost<{ apiKey: string }>(`/apps/${app.id}/api-key`);
            setNewApiKey(response.apiKey);
            onKeyRotated();
        } finally {
            setIsRotating(false);
        }
    };

    return (
        <div className="grid gap-8 lg:grid-cols-2">
            <div className="space-y-6">
                <Section title="Hosted pricing page" description="Share this link, or link to it from your app. Subscribers pick a plan and pay with Razorpay.">
                    <CopyField value={app.pricingPageUrl} />
                    <Button variant="outline" size="sm" asChild>
                        <a href={app.pricingPageUrl} target="_blank" rel="noreferrer">
                            <ExternalLink className="mr-2 h-4 w-4" />
                            Open pricing page
                        </a>
                    </Button>
                </Section>

                <Section title="API key" description="Your app's server uses this key to start checkouts and check subscriptions. Never put it in frontend code.">
                    {newApiKey ? (
                        <>
                            <CopyField value={newApiKey} />
                            <Alert variant="destructive">
                                <AlertDescription>Store this key now. It is shown only once.</AlertDescription>
                            </Alert>
                        </>
                    ) : app.apiKey ? (
                        <p className="text-sm">
                            <span className="font-mono">sk_{app.apiKey.keyId}_••••</span> · created {formatDate(app.apiKey.createdAt)} · last used{" "}
                            {formatDate(app.apiKey.lastUsedAt)}
                        </p>
                    ) : (
                        <p className="text-sm text-muted-foreground">No key yet.</p>
                    )}
                    <Button size="sm" variant={app.apiKey ? "secondary" : "default"} onClick={rotateKey} disabled={isRotating}>
                        <KeyRound className="mr-2 h-4 w-4" />
                        {app.apiKey ? "Rotate key" : "Create API key"}
                    </Button>
                </Section>

                <Section
                    title="Callback signing secret"
                    description={`Events are sent to ${app.callbackUrl ?? "your callback URL (set it in Settings)"}. Verify the x-billing-signature header with this secret.`}
                >
                    <CopyField value={app.webhookSecret} isSecret />
                </Section>

                <Section title="Razorpay webhook URL" description="Add this URL once in the Razorpay dashboard. One URL serves all of your apps.">
                    <CopyField value={app.webhookUrl} />
                </Section>
            </div>

            <Section title="Use it from your app's server" description="Start a checkout, then give checkoutParams to the Razorpay widget.">
                <pre className="overflow-x-auto rounded-lg bg-gray-950 p-4 text-xs leading-relaxed text-gray-100">
                    {`curl -X POST ${apiBase}/v1/checkout \\
  -H "Authorization: Bearer $BILLING_API_KEY" \\
  -H "Content-Type: application/json" \\
  -d '{
    "planId": "<plan id>",
    "subscriber": {
      "email": "asha@example.com",
      "externalId": "<your user id>"
    }
  }'

# Does this user have access?
curl "${apiBase}/v1/subscription?externalId=<your user id>" \\
  -H "Authorization: Bearer $BILLING_API_KEY"

# List the plans you can sell
curl ${apiBase}/v1/plans \\
  -H "Authorization: Bearer $BILLING_API_KEY"`}
                </pre>
            </Section>
        </div>
    );
}

function Section({ title, description, children }: { title: string; description: string; children: ReactNode }) {
    return (
        <section className="space-y-2">
            <h3 className="font-semibold">{title}</h3>
            <p className="text-sm text-muted-foreground">{description}</p>
            {children}
        </section>
    );
}
