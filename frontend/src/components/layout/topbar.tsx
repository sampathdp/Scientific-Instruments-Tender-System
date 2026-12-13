"use client";

import { ChevronRight, LogOut, Menu, UserRound } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useAuth } from "@/components/auth/auth-provider";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { GlobalSearch } from "./global-search";
import { NotificationBell } from "./notification-bell";
import { SEGMENT_LABELS } from "./nav";

const ULID = /^[0-9a-hjkmnp-tv-z]{26}$/i;

function Breadcrumbs() {
  const pathname = usePathname();
  const parts = pathname.split("/").filter(Boolean);
  return (
    <nav aria-label="Breadcrumb" className="hidden items-center gap-1 text-xs text-slate-500 md:flex">
      {parts.map((p, i) => {
        const href = `/${parts.slice(0, i + 1).join("/")}`;
        const label = ULID.test(p) ? "Details" : (SEGMENT_LABELS[p] ?? p);
        const last = i === parts.length - 1;
        return (
          <span key={href} className="flex items-center gap-1">
            {i > 0 && <ChevronRight className="size-3 text-slate-300" />}
            {last ? <span className="font-medium text-slate-700">{label}</span> : <Link href={href} className="hover:text-slate-800">{label}</Link>}
          </span>
        );
      })}
    </nav>
  );
}

export function Topbar({ onMenu }: { onMenu: () => void }) {
  const { user, logout } = useAuth();
  const initials = (user?.name ?? "?").split(" ").map((s) => s[0]).slice(0, 2).join("");

  return (
    <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur no-print">
      <div className="flex h-14 items-center gap-3 px-4 lg:px-6">
        <button type="button" onClick={onMenu} className="rounded-md p-2 text-slate-600 hover:bg-slate-100 lg:hidden" aria-label="Open navigation">
          <Menu className="size-5" />
        </button>
        <div className="flex flex-1 items-center gap-4">
          <GlobalSearch />
        </div>
        <span className="hidden rounded bg-amber-100 px-2 py-0.5 text-[11px] font-semibold tracking-wide text-amber-800 sm:inline">DEMO</span>
        <NotificationBell unread={user?.unread_notifications ?? 0} />
        <DropdownMenu>
          <DropdownMenuTrigger className="flex items-center gap-2 rounded-md py-1 pl-1 pr-2 hover:bg-slate-100" aria-label="Account menu">
            <span className="flex size-8 items-center justify-center rounded-full bg-navy-800 text-xs font-semibold text-white">{initials}</span>
            <span className="hidden text-left md:block">
              <span className="block text-sm font-medium leading-tight text-slate-800">{user?.name}</span>
              <span className="block text-[11px] leading-tight text-slate-500">{user?.role.name}</span>
            </span>
          </DropdownMenuTrigger>
          <DropdownMenuContent>
            <DropdownMenuLabel>
              <span className="block text-sm text-slate-800">{user?.name}</span>
              <span className="block font-normal">{user?.email}</span>
            </DropdownMenuLabel>
            <DropdownMenuSeparator />
            <DropdownMenuItem asChild>
              <Link href="/notifications"><UserRound /> My notifications</Link>
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={() => void logout()} className="text-red-700">
              <LogOut /> Sign out
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
      <div className="flex h-8 items-center border-t border-slate-100 px-4 lg:px-6">
        <Breadcrumbs />
      </div>
    </header>
  );
}
