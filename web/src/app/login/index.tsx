import { useEffect, useState, type FormEvent } from "react";
import { useNavigate } from "react-router";
import { EyeIcon, EyeOffIcon, Loader2 } from "lucide-react";
import Loader from "@/components/loader";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { Session } from "@/lib/types";
import { apiPost, fetchSession } from "@/services";

const MIN_PASSWORD_LENGTH = 10;

export function LoginPage() {
    const navigate = useNavigate();
    const [session, setSession] = useState<Session | null>(null);
    const [username, setUsername] = useState("");
    const [password, setPassword] = useState("");
    const [confirmPassword, setConfirmPassword] = useState("");
    const [showPassword, setShowPassword] = useState(false);
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [formError, setFormError] = useState("");

    useEffect(() => {
        fetchSession<Session>().then((current) => {
            if (current.authenticated) {
                navigate("/overview", { replace: true });
                return;
            }
            setSession(current);
        });
    }, [navigate]);

    if (!session) {
        return <Loader />;
    }

    const isSetup = session.needsSetup;

    const submit = async (event: FormEvent) => {
        event.preventDefault();
        setFormError("");
        if (isSetup && password.length < MIN_PASSWORD_LENGTH) {
            setFormError(`Use at least ${MIN_PASSWORD_LENGTH} characters for the password.`);
            return;
        }
        if (isSetup && password !== confirmPassword) {
            setFormError("The passwords do not match.");
            return;
        }

        setIsSubmitting(true);
        try {
            await apiPost(isSetup ? "/auth/setup" : "/auth/login", { username, password });
            navigate("/overview", { replace: true });
        } catch {
            setIsSubmitting(false);
        }
    };

    return (
        <div className="flex min-h-screen items-center justify-center bg-gradient-to-b from-blue-600 via-blue-700 to-blue-600 p-4">
            <Card className="w-full max-w-sm shadow-xl">
                <CardHeader className="text-center">
                    <CardTitle className="text-2xl">➤ Billing Engine</CardTitle>
                    <CardDescription>{isSetup ? "Create the admin account for this installation." : "Sign in to your payments dashboard."}</CardDescription>
                </CardHeader>
                <CardContent>
                    <form onSubmit={submit} className="grid gap-4">
                        <div className="grid gap-2">
                            <Label htmlFor="username">Username</Label>
                            <Input id="username" autoComplete="username" value={username} onChange={(e) => setUsername(e.target.value)} required minLength={3} />
                        </div>
                        <div className="grid gap-2">
                            <Label htmlFor="password">Password</Label>
                            <div className="relative">
                                <Input
                                    id="password"
                                    type={showPassword ? "text" : "password"}
                                    autoComplete={isSetup ? "new-password" : "current-password"}
                                    value={password}
                                    onChange={(e) => setPassword(e.target.value)}
                                    required
                                />
                                <button type="button" className="absolute right-0 top-0 h-full px-3" onClick={() => setShowPassword((shown) => !shown)}>
                                    {showPassword ? <EyeOffIcon className="h-4 w-4" /> : <EyeIcon className="h-4 w-4" />}
                                    <span className="sr-only">{showPassword ? "Hide password" : "Show password"}</span>
                                </button>
                            </div>
                        </div>
                        {isSetup && (
                            <div className="grid gap-2">
                                <Label htmlFor="confirm-password">Confirm password</Label>
                                <Input
                                    id="confirm-password"
                                    type={showPassword ? "text" : "password"}
                                    autoComplete="new-password"
                                    value={confirmPassword}
                                    onChange={(e) => setConfirmPassword(e.target.value)}
                                    required
                                />
                            </div>
                        )}
                        {formError && <p className="text-sm text-red-600">{formError}</p>}
                        <Button type="submit" disabled={isSubmitting} className="w-full">
                            {isSubmitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                            {isSetup ? "Create admin account" : "Sign in"}
                        </Button>
                    </form>
                </CardContent>
            </Card>
        </div>
    );
}
