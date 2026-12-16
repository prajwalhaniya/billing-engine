import { useState } from "react";
import { Copy, Eye, EyeOff } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useToast } from "@/hooks/use-toast";

export function CopyField({ value, isSecret = false }: { value: string; isSecret?: boolean }) {
    const { toast } = useToast();
    const [isRevealed, setIsRevealed] = useState(!isSecret);

    const copy = async () => {
        await navigator.clipboard.writeText(value);
        toast({ title: "Copied to clipboard" });
    };

    return (
        <div className="flex gap-2">
            <Input readOnly value={isRevealed ? value : "•".repeat(Math.min(value.length, 32))} className="font-mono text-xs" />
            {isSecret && (
                <Button variant="outline" size="icon" onClick={() => setIsRevealed((revealed) => !revealed)}>
                    {isRevealed ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    <span className="sr-only">{isRevealed ? "Hide" : "Show"}</span>
                </Button>
            )}
            <Button variant="outline" size="icon" onClick={copy}>
                <Copy className="h-4 w-4" />
                <span className="sr-only">Copy</span>
            </Button>
        </div>
    );
}
