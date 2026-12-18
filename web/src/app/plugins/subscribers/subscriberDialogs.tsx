import { useEffect, useState, type FormEvent } from "react";
import { LabeledInput } from "@/components/billing/labeledInput";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import type { Plan, SubscriberProfile, Subscription } from "@/lib/types";
import { apiGet } from "@/services";

const DEFAULT_GRANT_DAYS = 30;
const MILLISECONDS_PER_DAY = 24 * 60 * 60 * 1000;

export interface GrantRequest {
    planId: string;
    endsAt: string;
    note: string;
}

export interface ProfileChanges {
    email: string;
    name: string;
    phone: string;
    externalId: string;
}

interface DialogProps<T> {
    open: boolean;
    onClose: () => void;
    onSubmit: (values: T) => Promise<void>;
}

export function GrantDialog({
    open,
    onClose,
    onSubmit,
    appId,
    subscription,
}: DialogProps<GrantRequest> & { appId: string; subscription: Subscription }) {
    const [plans, setPlans] = useState<Plan[]>([]);
    const [planId, setPlanId] = useState("");
    const [endDate, setEndDate] = useState("");
    const [note, setNote] = useState("");

    useEffect(() => {
        if (!open) {
            return;
        }
        apiGet<{ plans: Plan[] }>(`/apps/${appId}/plans`).then((response) => {
            setPlans(response.plans);
            setPlanId(subscription.planId ?? response.plans[0]?.id ?? "");
        });
        setEndDate(defaultEndDate(subscription));
        setNote("");
    }, [open, appId, subscription]);

    const submit = async (event: FormEvent) => {
        event.preventDefault();
        await onSubmit({ planId, endsAt: endOfLocalDay(endDate), note });
    };

    return (
        <Dialog open={open} onOpenChange={(isOpen) => !isOpen && onClose()}>
            <DialogContent>
                <form onSubmit={submit} className="space-y-4">
                    <DialogHeader>
                        <DialogTitle>Grant or extend access</DialogTitle>
                        <DialogDescription>
                            The subscriber gets the plan until the end of the chosen day. No payment is taken. Plans that are not for sale can be granted too.
                        </DialogDescription>
                    </DialogHeader>
                    <label className="block space-y-1">
                        <span className="text-sm font-medium">Plan</span>
                        <select
                            className="h-9 w-full rounded-md border bg-white px-2 text-sm"
                            value={planId}
                            onChange={(event) => setPlanId(event.target.value)}
                            required
                        >
                            {plans.map((plan) => (
                                <option key={plan.id} value={plan.id}>
                                    {plan.name}
                                    {!plan.isActive && " (not for sale)"}
                                </option>
                            ))}
                        </select>
                    </label>
                    <LabeledInput label="Access until" type="date" value={endDate} onChange={setEndDate} />
                    <label className="block space-y-1">
                        <span className="text-sm font-medium">Note (optional)</span>
                        <Textarea value={note} maxLength={500} placeholder="For example: 14 day trial" onChange={(event) => setNote(event.target.value)} />
                    </label>
                    <DialogFooter>
                        <Button type="button" variant="ghost" onClick={onClose}>
                            Close
                        </Button>
                        <Button type="submit" disabled={!planId || !endDate}>
                            Grant access
                        </Button>
                    </DialogFooter>
                </form>
            </DialogContent>
        </Dialog>
    );
}

export function CancelDialog({ open, onClose, onSubmit, planName }: DialogProps<string> & { planName: string | null }) {
    const [note, setNote] = useState("");

    useEffect(() => {
        if (open) {
            setNote("");
        }
    }, [open]);

    const submit = async (event: FormEvent) => {
        event.preventDefault();
        await onSubmit(note);
    };

    return (
        <Dialog open={open} onOpenChange={(isOpen) => !isOpen && onClose()}>
            <DialogContent>
                <form onSubmit={submit} className="space-y-4">
                    <DialogHeader>
                        <DialogTitle>Cancel {planName ?? "the subscription"}?</DialogTitle>
                        <DialogDescription>
                            Access stops now. No money is refunded. To refund a payment, use the Razorpay dashboard.
                        </DialogDescription>
                    </DialogHeader>
                    <label className="block space-y-1">
                        <span className="text-sm font-medium">Reason (optional)</span>
                        <Textarea value={note} maxLength={500} onChange={(event) => setNote(event.target.value)} />
                    </label>
                    <DialogFooter>
                        <Button type="button" variant="ghost" onClick={onClose}>
                            Keep subscription
                        </Button>
                        <Button type="submit" variant="destructive">
                            Cancel subscription
                        </Button>
                    </DialogFooter>
                </form>
            </DialogContent>
        </Dialog>
    );
}

export function EditProfileDialog({ open, onClose, onSubmit, subscriber }: DialogProps<ProfileChanges> & { subscriber: SubscriberProfile }) {
    const [form, setForm] = useState<ProfileChanges>(toProfileForm(subscriber));

    useEffect(() => {
        if (open) {
            setForm(toProfileForm(subscriber));
        }
    }, [open, subscriber]);

    const field = (key: keyof ProfileChanges) => (value: string) => setForm((current) => ({ ...current, [key]: value }));

    const submit = async (event: FormEvent) => {
        event.preventDefault();
        await onSubmit(form);
    };

    return (
        <Dialog open={open} onOpenChange={(isOpen) => !isOpen && onClose()}>
            <DialogContent>
                <form onSubmit={submit} className="space-y-4">
                    <DialogHeader>
                        <DialogTitle>Edit subscriber</DialogTitle>
                        <DialogDescription>
                            The user ID links this subscriber to the user in your app. Change it only if the app uses a new ID for this person.
                        </DialogDescription>
                    </DialogHeader>
                    <div className="grid gap-3">
                        <LabeledInput label="Email" type="email" value={form.email} onChange={field("email")} />
                        <LabeledInput label="Name" value={form.name} onChange={field("name")} />
                        <LabeledInput label="Phone" value={form.phone} onChange={field("phone")} />
                        <LabeledInput label="User ID in the app" value={form.externalId} onChange={field("externalId")} />
                    </div>
                    <DialogFooter>
                        <Button type="button" variant="ghost" onClick={onClose}>
                            Close
                        </Button>
                        <Button type="submit">Save</Button>
                    </DialogFooter>
                </form>
            </DialogContent>
        </Dialog>
    );
}

function toProfileForm(subscriber: SubscriberProfile): ProfileChanges {
    return {
        email: subscriber.email,
        name: subscriber.name ?? "",
        phone: subscriber.phone ?? "",
        externalId: subscriber.externalId ?? "",
    };
}

function defaultEndDate(subscription: Subscription): string {
    const runningPeriodEnd = subscription.status === "active" ? subscription.currentPeriodEnd : null;
    const start = runningPeriodEnd ? new Date(runningPeriodEnd) : new Date();
    return toDateInputValue(new Date(start.getTime() + DEFAULT_GRANT_DAYS * MILLISECONDS_PER_DAY));
}

function toDateInputValue(date: Date): string {
    const month = String(date.getMonth() + 1).padStart(2, "0");
    const day = String(date.getDate()).padStart(2, "0");
    return `${date.getFullYear()}-${month}-${day}`;
}

function endOfLocalDay(dateInputValue: string): string {
    return new Date(`${dateInputValue}T23:59:59`).toISOString();
}
