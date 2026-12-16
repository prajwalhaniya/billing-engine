import { useCallback, useEffect, useState } from "react";
import { Pause, Pencil, Play, Plus, Save, Trash2, X } from "lucide-react";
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
import { formatMoney, toMajorUnits, toMinorUnits } from "@/lib/money";
import type { BillingInterval, Plan } from "@/lib/types";
import { apiDelete, apiGet, apiPatch, apiPost } from "@/services";

interface PlanForm {
    name: string;
    price: string;
    currency: string;
    billingInterval: BillingInterval;
}

const EMPTY_PLAN_FORM: PlanForm = { name: "", price: "", currency: "INR", billingInterval: "monthly" };

export function PlansTab({ appId }: { appId: string }) {
    const [plans, setPlans] = useState<Plan[]>([]);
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

    const createPlan = async () => {
        if (!newPlan.name || Number(newPlan.price) <= 0) {
            return;
        }
        await apiPost(`/apps/${appId}/plans`, toPlanBody(newPlan));
        setNewPlan(EMPTY_PLAN_FORM);
        await loadPlans();
    };

    const startEditing = (plan: Plan) => {
        setEditingPlanId(plan.id);
        setEditForm({ name: plan.name, price: toMajorUnits(plan.amountMinor), currency: plan.currency, billingInterval: plan.billingInterval });
    };

    const saveEdit = async (planId: string) => {
        await apiPatch(`/plans/${planId}`, toPlanBody(editForm));
        setEditingPlanId(null);
        await loadPlans();
    };

    const toggleSales = async (plan: Plan) => {
        await apiPatch(`/plans/${plan.id}`, { isActive: !plan.isActive });
        await loadPlans();
    };

    const archiveConfirmed = async () => {
        if (!planToArchive) {
            return;
        }
        await apiDelete(`/plans/${planToArchive.id}`);
        setPlanToArchive(null);
        await loadPlans();
    };

    return (
        <div className="space-y-4">
            <Card>
                <CardContent className="grid grid-cols-1 gap-3 py-4 md:grid-cols-5">
                    <PlanFields form={newPlan} onChange={setNewPlan} />
                    <Button onClick={createPlan}>
                        <Plus className="mr-2 h-4 w-4" />
                        Add plan
                    </Button>
                </CardContent>
            </Card>

            {plans.length === 0 && <p className="text-sm text-muted-foreground">No plans yet. Add the first one above.</p>}

            {plans.map((plan) => (
                <Card key={plan.id} className={plan.isActive ? "" : "opacity-60"}>
                    <CardContent className="flex items-center justify-between gap-3 py-4">
                        {editingPlanId === plan.id ? (
                            <div className="grid w-full grid-cols-1 gap-3 md:grid-cols-5">
                                <PlanFields form={editForm} onChange={setEditForm} />
                                <div className="flex gap-2">
                                    <Button size="sm" onClick={() => saveEdit(plan.id)}>
                                        <Save className="h-4 w-4" />
                                    </Button>
                                    <Button size="sm" variant="ghost" onClick={() => setEditingPlanId(null)}>
                                        <X className="h-4 w-4" />
                                    </Button>
                                </div>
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
                                </div>
                                <div className="flex gap-1">
                                    <Button size="sm" variant="ghost" title={plan.isActive ? "Stop selling" : "Resume selling"} onClick={() => toggleSales(plan)}>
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
                        <AlertDialogAction className="bg-red-600 hover:bg-red-700" onClick={archiveConfirmed}>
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
            <Input type="number" min="1" step="0.01" placeholder="Price, e.g. 499" value={form.price} onChange={(event) => onChange({ ...form, price: event.target.value })} />
            <Input placeholder="Currency" maxLength={3} value={form.currency} onChange={(event) => onChange({ ...form, currency: event.target.value.toUpperCase() })} />
            <select
                className="h-9 rounded-md border bg-white px-2 text-sm"
                value={form.billingInterval}
                onChange={(event) => onChange({ ...form, billingInterval: event.target.value as BillingInterval })}
            >
                <option value="monthly">Monthly</option>
                <option value="yearly">Yearly</option>
            </select>
        </>
    );
}

function toPlanBody(form: PlanForm) {
    return { name: form.name, amountMinor: toMinorUnits(form.price), currency: form.currency, billingInterval: form.billingInterval };
}
