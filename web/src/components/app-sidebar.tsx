import { ChartNoAxesCombined, CreditCard, Layers, LayoutGrid, ReceiptText, Settings, Users } from "lucide-react";
import { useLocation } from "react-router";
import { NavMain, type NavSection } from "@/components/nav-main";
import { NavUser } from "@/components/nav-user";
import { Sidebar, SidebarContent, SidebarFooter, SidebarHeader, SidebarRail } from "@/components/ui/sidebar";

const NAVIGATION: NavSection[] = [
    {
        title: "General",
        icon: Layers,
        items: [
            { title: "Overview", icon: ChartNoAxesCombined, url: "/overview" },
            { title: "Apps", icon: LayoutGrid, url: "/apps" },
            { title: "Payments", icon: CreditCard, url: "/payments" },
            { title: "Subscribers", icon: Users, url: "/subscribers" },
        ],
    },
    {
        title: "Settings",
        icon: Settings,
        items: [
            { title: "Invoices", icon: ReceiptText, url: "/invoice" },
        ],
    },
];

export function AppSidebar() {
    const { pathname } = useLocation();

    return (
        <Sidebar className="bg-gradient-to-b from-blue-600 via-blue-700 to-blue-600 shadow-xl rounded-r-2xl">
            <SidebarHeader>
                <div className="flex items-center justify-center py-4">
                    <span className="text-2xl font-extrabold bg-gradient-to-r from-blue-600 via-blue-700 to-blue-600 bg-clip-text text-transparent">➤ Billing Engine</span>
                </div>
            </SidebarHeader>
            <SidebarContent className="px-2">
                <NavMain sections={NAVIGATION} activePath={pathname} />
            </SidebarContent>
            <SidebarFooter className="mt-auto bg-white/10 rounded-xl mx-2 mb-4 p-2">
                <NavUser />
            </SidebarFooter>
            <SidebarRail />
        </Sidebar>
    );
}
