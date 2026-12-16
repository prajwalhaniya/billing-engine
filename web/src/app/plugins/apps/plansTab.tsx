import { useCallback, useEffect, useState, type FormEvent } from "react";
import { Check, Pause, Pencil, Play, Plus, Save, Trash2, X } from "lucide-react";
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
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/hooks/use-toast";
import { formatMoney, parseMajorAmount, toMajorUnits } from "@/lib/money";
import type { BillingInterval, Plan } from "@/lib/types";
import { apiDelete, apiGet, apiPatch, apiPost } from "@/services";

interface PlanForm {
    name: string;
    price: string;
    currency: string;
    billingInterval: BillingInterval;
    features: string;
}

interface PlanBody {
    name: string;
    amountMinor: number;
    currency: string;
    billingInterval: BillingInterval;
    features: string[];
}

type PlanBodyResult = { body: PlanBody; error?: undefined } | { body?: undefined; error: string };

const EMPTY_PLAN_FORM: PlanForm = { name: "", price: "", currency: "INR", billingInterval: "monthly", features: "" };
const MAX_FEATURES = 20;
const MAX_FEATURE_LENGTH = 120;

export function PlansTab({ appId }: { appId: string }) {
    const { toast } = useToast();
    const [plans, setPlans] = useState<Plan[]>([]);
    const [createError, setCreateError] = useState("");
    const [editError, setEditError] = useState("");
    const [newPlan, setNewPlan] = useState<PlanForm>(EMPTY_PLAN_FORM);
    const [editingPlanId, setEditingPlanId] = useState<string | null>(null);
    const [editForm, setEditForm] = useState<PlanForm>(EMPTY_PLAN_FORM);
    const [planToArchive, setPlanToArchive] = useState<Plan | null>(null);

    const loadPlans = useCallback(async () => {
        const response = await apiGet<{ plans: Plan[] }>(`/apps/${appId}/plans`);
        setPlans(response.plans);
    }, [appId]);

    useEffect(() => {
        loadPlans();
    }, [loadPlans]);

    const createPlan = async (event: FormEvent) => {
        event.preventDefault();
        const { body, error } = buildPlanBody(newPlan);
        setCreateError(error ?? "");
        if (!body) {
            return;
        }
        await runAndReload(() => apiPost(`/apps/${appId}/plans`, body), `${body.name} added`);
        setNewPlan(EMPTY_PLAN_FORM);
    };

    const startEditing = (plan: Plan) => {
        setEditError("");
        setEditingPlanId(plan.id);
        setEditForm({
            name: plan.name,
            price: toMajorUnits(plan.amountMinor),
            currency: plan.currency,
            billingInterval: plan.billingInterval,
            features: plan.features.join("\n"),
        });
    };

    const saveEdit = async (event: FormEvent, planId: string) => {
        event.preventDefault();
        const { body, error } = buildPlanBody(editForm);
        setEditError(error ?? "");
        if (!body) {
            return;
        }
        await runAndReload(() => apiPatch(`/plans/${planId}`, body), `${body.name} updated`);
        setEditingPlanId(null);
    };

    const toggleSales = async (plan: Plan) => {
        const message = plan.isActive ? `${plan.name} is no longer for sale` : `${plan.name} is for sale again`;
        await runAndReload(() => apiPatch(`/plans/${plan.id}`, { isActive: !plan.isActive }), message);
    };

    const archiveConfirmed = async () => {
        if (!planToArchive) {
            return;
        }
        await runAndReload(() => apiDelete(`/plans/${planToArchive.id}`), `${planToArchive.name} archived`);
        setPlanToArchive(null);
    };

    const runAndReload = async (request: () => Promise<unknown>, successMessage: string) => {
        await request();
        toast({ title: successMessage });
        await loadPlans();
    };

    return (
        <div className="space-y-4">
            <Card>
                <CardContent className="space-y-2 py-4">
                    <form onSubmit={(event) => createPlan(event).catch(ignoreReportedError)} className="space-y-3">
                        <div className="grid grid-cols-1 gap-3 md:grid-cols-5">
                            <PlanFields form={newPlan} onChange={setNewPlan} />
                            <Button type="submit">
                                <Plus className="mr-2 h-4 w-4" />
                                Add plan
                            </Button>
                        </div>
                        <FeaturesField form={newPlan} onChange={setNewPlan} />
                    </form>
                    {createError && <p className="text-sm text-red-600">{createError}</p>}
                </CardContent>
            </Card>

            {plans.length === 0 && <p className="text-sm text-muted-foreground">No plans yet. Add the first one above.</p>}

            {plans.map((plan) => (
                <Card key={plan.id} className={plan.isActive ? "" : "opacity-60"}>
                    <CardContent className="flex items-center justify-between gap-3 py-4">
                        {editingPlanId === plan.id ? (
                            <div className="w-full space-y-2">
                                <form onSubmit={(event) => saveEdit(event, plan.id).catch(ignoreReportedError)} className="space-y-3">
                                    <div className="grid grid-cols-1 gap-3 md:grid-cols-5">
                                        <PlanFields form={editForm} onChange={setEditForm} />
                                        <div className="flex gap-2">
                                            <Button type="submit" size="sm" title="Save">
                                                <Save className="h-4 w-4" />
                                            </Button>
                                            <Button type="button" size="sm" variant="ghost" title="Cancel" onClick={() => setEditingPlanId(null)}>
                                                <X className="h-4 w-4" />
                                            </Button>
                                        </div>
                                    </div>
                                    <FeaturesField form={editForm} onChange={setEditForm} />
                                </form>
                                {editError && <p className="text-sm text-red-600">{editError}</p>}
                            </div>
                        ) : (
                            <>
                                <div>
                                    <h3 className="font-semibold">
                                        {plan.name} {!plan.isActive && <span className="text-xs font-normal">(not for sale)</span>}
                                    </h3>
                                    <p className="text-sm text-muted-foreground">
                                        {formatMoney(plan.amountMinor, plan.currency)} / {plan.billingInterval === "yearly" ? "year" : "month"}
                                    </p>
                                    {plan.features.length > 0 ? (
                                        <ul className="mt-2 space-y-1 text-sm">
                                            {plan.features.map((feature, index) => (
                                                <li key={index} className="flex gap-2">
                                                    <Check className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                                                    {feature}
                                                </li>
                                            ))}
                                        </ul>
                                    ) : (
                                        <p className="mt-2 text-xs text-muted-foreground">No features listed. Edit the plan to show customers what they get.</p>
                                    )}
                                </div>
                                <div className="flex gap-1">
                                    <Button size="sm" variant="ghost" title={plan.isActive ? "Stop selling" : "Resume selling"} onClick={() => toggleSales(plan).catch(ignoreReportedError)}>
                                        {plan.isActive ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
                                    </Button>
                                    <Button size="sm" variant="ghost" title="Edit" onClick={() => startEditing(plan)}>
                                        <Pencil className="h-4 w-4" />
                                    </Button>
                                    <Button size="sm" variant="ghost" title="Archive" onClick={() => setPlanToArchive(plan)}>
                                        <Trash2 className="h-4 w-4 text-red-500" />
                                    </Button>
                                </div>
                            </>
                        )}
                    </CardContent>
                </Card>
            ))}

            <AlertDialog open={planToArchive !== null} onOpenChange={() => setPlanToArchive(null)}>
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>Archive {planToArchive?.name}?</AlertDialogTitle>
                        <AlertDialogDescription>
                            Customers can no longer buy this plan. Existing subscribers keep their access, and past payments stay in your reports.
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel>Cancel</AlertDialogCancel>
                        <AlertDialogAction className="bg-red-600 hover:bg-red-700" onClick={() => archiveConfirmed().catch(ignoreReportedError)}>
                            Archive plan
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        </div>
    );
}

function PlanFields({ form, onChange }: { form: PlanForm; onChange: (form: PlanForm) => void }) {
    return (
        <>
            <Input placeholder="Plan name" value={form.name} onChange={(event) => onChange({ ...form, name: event.target.value })} />
            <Input inputMode="decimal" placeholder="Price, e.g. 499" value={form.price} onChange={(event) => onChange({ ...form, price: event.target.value })} />
            <Input placeholder="Currency" maxLength={3} value={form.currency} onChange={(event) => onChange({ ...form, currency: event.target.value.toUpperCase() })} />
            <select
                className="h-10 rounded-md border bg-white px-2 text-sm"
                value={form.billingInterval}
                onChange={(event) => onChange({ ...form, billingInterval: event.target.value as BillingInterval })}
            >
                <option value="monthly">Monthly</option>
                <option value="yearly">Yearly</option>
            </select>
        </>
    );
}

function FeaturesField({ form, onChange }: { form: PlanForm; onChange: (form: PlanForm) => void }) {
    return (
        <label className="block space-y-1">
            <span className="text-sm font-medium">What's included</span>
            <span className="block text-xs text-muted-foreground">One feature per line. Customers see these as a checklist on the pricing page.</span>
            <Textarea
                rows={4}
                placeholder={"Unlimited books\nCustom domain\nPriority support"}
                value={form.features}
                onChange={(event) => onChange({ ...form, features: event.target.value })}
            />
        </label>
    );
}

function buildPlanBody(form: PlanForm): PlanBodyResult {
    const name = form.name.trim();
    if (!name) {
        return { error: "Enter a plan name." };
    }
    if (!form.price.trim()) {
        return { error: "Enter a price." };
    }
    const amountMinor = parseMajorAmount(form.price);
    if (amountMinor === null) {
        return { error: `"${form.price}" is not a valid price. Enter an amount such as 499, 1,499 or 14.99.` };
    }
    const currency = form.currency.trim().toUpperCase();
    if (!/^[A-Z]{3}$/.test(currency)) {
        return { error: "Enter a 3-letter currency code, such as INR." };
    }
    const features = form.features
        .split("\n")
        .map((line) => line.trim())
        .filter(Boolean);
    if (features.length > MAX_FEATURES) {
        return { error: `List at most ${MAX_FEATURES} features. You have ${features.length}.` };
    }
    const tooLongFeature = features.find((feature) => feature.length > MAX_FEATURE_LENGTH);
    if (tooLongFeature) {
        return { error: `Keep each feature under ${MAX_FEATURE_LENGTH} characters: "${tooLongFeature.slice(0, 40)}…"` };
    }
    return { body: { name, amountMinor, currency, billingInterval: form.billingInterval, features } };
}

function ignoreReportedError() {
    // apiPost/apiPatch/apiDelete already showed the failure in a toast.
}
