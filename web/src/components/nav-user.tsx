import { useEffect, useState } from "react";
import { useNavigate } from "react-router";
import { LogOutIcon, UserRound } from "lucide-react";
import { Button } from "@/components/ui/button";
import { SidebarMenu, SidebarMenuItem } from "@/components/ui/sidebar";
import { apiGet, apiPost } from "@/services";

export function NavUser() {
    const navigate = useNavigate();
    const [username, setUsername] = useState("");

    useEffect(() => {
        apiGet<{ username: string }>("/me").then((me) => setUsername(me.username));
    }, []);

    const signOut = async () => {
        await apiPost("/auth/logout");
        navigate("/login", { replace: true });
    };

    return (
        <SidebarMenu>
            <SidebarMenuItem className="space-y-2">
                <p className="flex items-center gap-2 px-2 text-sm text-white">
                    <UserRound className="h-4 w-4" />
                    {username}
                </p>
                <Button variant="outline" className="w-full" onClick={signOut}>
                    <LogOutIcon className="mr-2 h-4 w-4" />
                    Sign out
                </Button>
            </SidebarMenuItem>
        </SidebarMenu>
    );
}
