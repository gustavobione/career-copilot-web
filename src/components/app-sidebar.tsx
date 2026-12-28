"use client";

import { Suspense } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Sidebar,
  SidebarContent,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
} from "@/components/ui/sidebar";
import { navGroups, type Screen } from "@/lib/nav";

function isActive(href: string, pathname: string | null) {
  if (!pathname) return false;
  // "/" has no subpages: every path would be under it.
  return pathname === href || (href !== "/" && pathname.startsWith(`${href}/`));
}

function NavMenu({ items, pathname }: { items: Screen[]; pathname: string | null }) {
  return (
    <SidebarMenu>
      {items.map((item) => {
        const active = isActive(item.href, pathname);
        return (
          <SidebarMenuItem key={item.href}>
            <SidebarMenuButton
              render={<Link href={item.href} aria-current={active ? "page" : undefined} />}
              isActive={active}
            >
              <item.icon aria-hidden />
              <span>{item.label}</span>
            </SidebarMenuButton>
          </SidebarMenuItem>
        );
      })}
    </SidebarMenu>
  );
}

function ActiveNavMenu({ items }: { items: Screen[] }) {
  return <NavMenu items={items} pathname={usePathname()} />;
}

export function AppSidebar() {
  return (
    <Sidebar>
      <SidebarHeader className="px-4 py-3">
        <span className="font-semibold">career-copilot</span>
        <span className="text-xs text-muted-foreground">seu olheiro de vagas e freelas</span>
      </SidebarHeader>
      <SidebarContent>
        {navGroups.map((group) => (
          <SidebarGroup key={group.label}>
            <SidebarGroupLabel>{group.label}</SidebarGroupLabel>
            <SidebarGroupContent>
              <Suspense fallback={<NavMenu items={group.items} pathname={null} />}>
                <ActiveNavMenu items={group.items} />
              </Suspense>
            </SidebarGroupContent>
          </SidebarGroup>
        ))}
      </SidebarContent>
    </Sidebar>
  );
}
