import { ChevronRight, ExternalLinkIcon, type LucideIcon } from "lucide-react";
import { Link } from "react-router";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import {
    SidebarGroup,
    SidebarGroupLabel,
    SidebarMenu,
    SidebarMenuButton,
    SidebarMenuItem,
    SidebarMenuSub,
    SidebarMenuSubButton,
    SidebarMenuSubItem,
} from "@/components/ui/sidebar";

export interface NavItem {
    title: string;
    url: string;
    icon: LucideIcon;
}

export interface NavSection {
    title: string;
    icon: LucideIcon;
    items: NavItem[];
}

const ITEM_STYLES = "flex items-center gap-3 rounded-lg px-3 py-1 transition-colors hover:bg-gray-100";
const ACTIVE_ITEM_STYLES = "bg-gray-200 font-bold";

export function NavMain({ sections, activePath }: { sections: NavSection[]; activePath: string }) {
    return (
        <SidebarGroup>
            <SidebarGroupLabel>Menu</SidebarGroupLabel>
            <SidebarMenu>
                {sections.map((section) => (
                    <Collapsible key={section.title} asChild defaultOpen className="group/collapsible">
                        <SidebarMenuItem>
                            <CollapsibleTrigger asChild>
                                <SidebarMenuButton tooltip={section.title}>
                                    <section.icon />
                                    <span>{section.title}</span>
                                    <ChevronRight className="ml-auto transition-transform duration-200 group-data-[state=open]/collapsible:rotate-90" />
                                </SidebarMenuButton>
                            </CollapsibleTrigger>
                            <CollapsibleContent>
                                <SidebarMenuSub>
                                    {section.items.map((item) => (
                                        <SidebarMenuSubItem key={item.title} className={`${ITEM_STYLES} ${item.url === activePath ? ACTIVE_ITEM_STYLES : ""}`}>
                                            <SidebarMenuSubButton asChild>
                                                {item.url.startsWith("http") ? (
                                                    <a href={item.url} target="_blank" rel="noreferrer">
                                                        <item.icon />
                                                        <span>{item.title}</span>
                                                        <ExternalLinkIcon className="h-4 w-4" />
                                                    </a>
                                                ) : (
                                                    <Link to={item.url}>
                                                        <item.icon />
                                                        <span>{item.title}</span>
                                                    </Link>
                                                )}
                                            </SidebarMenuSubButton>
                                        </SidebarMenuSubItem>
                                    ))}
                                </SidebarMenuSub>
                            </CollapsibleContent>
                        </SidebarMenuItem>
                    </Collapsible>
                ))}
            </SidebarMenu>
        </SidebarGroup>
    );
}
