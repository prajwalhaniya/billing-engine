import { Input } from "@/components/ui/input";

export function LabeledInput({
    label,
    value,
    onChange,
    placeholder,
    type = "text",
}: {
    label: string;
    value: string;
    onChange: (value: string) => void;
    placeholder?: string;
    type?: string;
}) {
    return (
        <label className="space-y-1">
            <span className="text-sm font-medium">{label}</span>
            <Input type={type} placeholder={placeholder} value={value} onChange={(event) => onChange(event.target.value)} />
        </label>
    );
}
