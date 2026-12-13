"use client";

import { Activity, ChevronDown, ChevronsLeft, ChevronsRight } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { useAuth } from "@/components/auth/auth-provider";
import { cn } from "@/lib/utils";
import { NAV, type NavItem } from "./nav";

function isActive(pathname: string, href: string) {
  return pathname === href || pathname.startsWith(`${href}/`);
}

export function Sidebar({ collapsed, onToggle, onNavigate }: { collapsed: boolean; onToggle?: () => void; onNavigate?: () => void }) {
  const pathname = usePathname();
  const { can } = useAuth();

  const groups = NAV.map((group) => ({ ...group, items: group.items.filter((i) => can(i.permission)) })).filter((g) => g.items.length);
  const activeGroup = groups.find((g) => g.items.some((i) => isActive(pathname, i.href)))?.label ?? null;

  // Accordion: one group open at a time, so the menu fits without scrolling.
  // The group holding the current page opens whenever the route changes.
  const [openGroup, setOpenGroup] = useState<string | null>(activeGroup);
  useEffect(() => {
    if (activeGroup) setOpenGroup(activeGroup);
  }, [activeGroup]);

  const renderItem = (item: NavItem) => {
    const active = isActive(pathname, item.href);
    const Icon = item.icon;
    return (
      <Link
        key={item.href}
        href={item.href}
        onClick={onNavigate}
        title={collapsed ? item.label : undefined}
        aria-current={active ? "page" : undefined}
        className={cn(
          "group mb-0.5 flex items-center gap-3 rounded-md px-2.5 py-2 text-sm transition-colors",
          active ? "bg-white/10 font-medium text-white" : "hover:bg-white/5 hover:text-white",
          collapsed && "justify-center px-0",
        )}
      >
        <Icon className={cn("size-4 shrink-0", active ? "text-teal-300" : "text-slate-400 group-hover:text-slate-200")} />
        {!collapsed && <span className="truncate">{item.label}</span>}
      </Link>
    );
  };

  return (
    <aside className={cn("flex h-full flex-col bg-navy-900 text-slate-300 transition-[width] duration-200", collapsed ? "w-16" : "w-60")}>
      <div className="flex h-14 shrink-0 items-center gap-2.5 border-b border-white/10 px-4">
        <div className="flex size-8 shrink-0 items-center justify-center rounded-md bg-teal-500/20 text-teal-300">
          <Activity className="size-4.5" />
        </div>
        {!collapsed && (
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold text-white">Scientific Instruments</p>
            <p className="text-[10px] font-semibold uppercase tracking-wider text-amber-300">Demo environment</p>
          </div>
        )}
      </div>
      <nav
        className="flex-1 overflow-y-auto px-2 py-3 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        aria-label="Main"
      >
        {groups.map((group, index) => {
          // Icon-only rail: no headers, just a divider between groups.
          if (collapsed) {
            return (
              <div key={group.label} className={cn(index > 0 && "mt-2 border-t border-white/10 pt-2")}>
                {group.items.map(renderItem)}
              </div>
            );
          }

          // A single-item group (Overview) needs no toggle.
          if (group.items.length === 1) {
            return (
              <div key={group.label} className="mb-2">
                {group.items.map(renderItem)}
              </div>
            );
          }

          const open = openGroup === group.label;
          const panelId = `nav-group-${group.label.toLowerCase().replace(/\s+/g, "-")}`;
          return (
            <div key={group.label} className="mb-1">
              <button
                type="button"
                onClick={() => setOpenGroup(open ? null : group.label)}
                aria-expanded={open}
                aria-controls={panelId}
                className={cn(
                  "flex w-full items-center justify-between rounded-md px-2.5 py-2 text-[11px] font-semibold uppercase tracking-wider transition-colors hover:bg-white/5 hover:text-slate-200",
                  activeGroup === group.label ? "text-slate-200" : "text-slate-500",
                )}
              >
                {group.label}
                <ChevronDown className={cn("size-3.5 transition-transform duration-200", open ? "rotate-0" : "-rotate-90")} />
              </button>
              <div
                id={panelId}
                className={cn("grid transition-[grid-template-rows] duration-200 ease-out", open ? "grid-rows-[1fr]" : "grid-rows-[0fr]")}
              >
                <div className="overflow-hidden" inert={!open}>
                  <div className="pt-0.5">{group.items.map(renderItem)}</div>
                </div>
              </div>
            </div>
          );
        })}
      </nav>
      {onToggle && (
        <button
          type="button"
          onClick={onToggle}
          className="flex h-10 shrink-0 items-center justify-center gap-2 border-t border-white/10 text-xs text-slate-400 hover:text-white"
          aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
        >
          {collapsed ? <ChevronsRight className="size-4" /> : <><ChevronsLeft className="size-4" /> Collapse</>}
        </button>
      )}
    </aside>
  );
}
