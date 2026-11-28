// src/components/Sidebar.tsx
"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import {
  LogOut,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
} from "lucide-react";
import { cn } from "@/lib/utils";
import {
  NAV_GROUP_LABELS,
  NAV_ITEMS,
  hidesAppChrome,
  type NavGroup,
  type NavItem,
} from "@/lib/nav";
import { createClient } from "@/lib/supabase/client";

const COLLAPSE_STORAGE_KEY = "dcs-sidebar-collapsed";
const GROUP_ORDER: NavGroup[] = ["workspace", "insights", "system"];

function getInitials(name: string | null): string {
  if (!name?.trim()) return "DC";
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((word) => word[0])
    .join("")
    .toUpperCase();
}

function BrandMark() {
  return (
    <span
      aria-hidden
      className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[var(--brand)] shadow-[0_1px_2px_rgba(0,0,0,0.35),inset_0_1px_0_rgba(255,255,255,0.22)]"
    >
      <svg
        width="18"
        height="18"
        viewBox="0 0 20 20"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        <rect
          x="2.25"
          y="3.5"
          width="15.5"
          height="13"
          rx="3"
          stroke="white"
          strokeWidth="1.75"
          strokeOpacity="0.92"
        />
        <path
          d="M8.5 7.4L13.1 10L8.5 12.6V7.4Z"
          fill="white"
        />
      </svg>
    </span>
  );
}

export function Sidebar({ mobile = false }: { mobile?: boolean }) {
  const pathname = usePathname();
  const router = useRouter();
  const supabase = useMemo(() => createClient(), []);
  const [role, setRole] = useState<string | null>(null);
  const [userName, setUserName] = useState<string | null>(null);
  const [collapsed, setCollapsed] = useState(false);

  useEffect(() => {
    if (mobile) return;
    try {
      const saved = window.localStorage.getItem(COLLAPSE_STORAGE_KEY);
      if (saved === "1") setCollapsed(true);
    } catch {
      // ignore storage errors
    }
  }, [mobile]);

  useEffect(() => {
    if (hidesAppChrome(pathname)) return;
    const fetchRole = async () => {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (user) {
        const { data } = await supabase
          .from("profiles")
          .select("role, full_name")
          .eq("id", user.id)
          .single();
        setRole(data?.role || null);
        setUserName(data?.full_name || null);
      }
    };
    fetchRole();
  }, [supabase, pathname]);

  const toggleCollapsed = () => {
    setCollapsed((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem(COLLAPSE_STORAGE_KEY, next ? "1" : "0");
      } catch {
        // ignore storage errors
      }
      return next;
    });
  };

  const handleLogout = async () => {
    await supabase.auth.signOut();
    router.push("/login");
    router.refresh();
  };

  const isPersonalHomeRole =
    role === "Digital Content Specialist" || role === "Instructional Designer";

  // Put My Projects first for DCS & IDs (their personal home), with All Projects right below.
  const groupedNavItems = useMemo(() => {
    let ordered: NavItem[] = NAV_ITEMS;
    if (isPersonalHomeRole) {
      const myProj = NAV_ITEMS.find((i) => i.href === "/my-projects");
      const dash = NAV_ITEMS.find((i) => i.href === "/");
      const rest = NAV_ITEMS.filter(
        (i) => i.href !== "/my-projects" && i.href !== "/",
      );
      ordered = [
        ...(myProj ? [{ ...myProj, title: "My Projects" }] : []),
        ...(dash ? [{ ...dash, title: "All Projects", href: "/?all=1" }] : []),
        ...rest,
      ];
    }

    return GROUP_ORDER.map((group) => ({
      group,
      label: NAV_GROUP_LABELS[group],
      items: ordered.filter((item) => item.group === group),
    })).filter((g) => g.items.length > 0);
  }, [isPersonalHomeRole]);

  // Don't render desktop chrome on public/auth routes (login, public feedback form, onboarding).
  if (!mobile && hidesAppChrome(pathname)) return null;

  const isCompact = !mobile && collapsed;
  const canCreateProject = role !== "Digital Content Specialist";

  return (
    <aside
      aria-label="Primary navigation"
      className={cn(
        // `print:hidden` because /reports prints the page it is on.
        "relative flex h-screen shrink-0 flex-col bg-[#0b1220] text-slate-100 transition-[width] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] print:hidden",
        "before:pointer-events-none before:absolute before:inset-x-0 before:top-0 before:h-40 before:bg-[radial-gradient(ellipse_at_top_left,rgba(42,120,214,0.16),transparent_70%)]",
        mobile
          ? "w-full border-none"
          : cn(
              "hidden border-r border-white/[0.08] md:flex",
              isCompact ? "w-[74px]" : "w-[248px]",
            ),
      )}
    >
      {/* Brand header — when collapsed, the Expand Sidebar toggle owns the very top slot */}
      <div
        className={cn(
          "relative flex h-16 shrink-0 items-center border-b border-white/[0.07]",
          isCompact ? "justify-center px-2" : "justify-between px-4",
        )}
      >
        {isCompact ? (
          <button
            type="button"
            onClick={toggleCollapsed}
            title="Expand sidebar"
            aria-label="Expand sidebar"
            className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg text-slate-300 transition-colors duration-150 hover:bg-white/[0.09] hover:text-white"
          >
            <PanelLeftOpen className="h-[18px] w-[18px]" />
          </button>
        ) : (
          <>
            <Link
              href={isPersonalHomeRole ? "/my-projects" : "/"}
              className="flex min-w-0 items-center gap-2.5 rounded-lg focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-400/60"
              title="DCS Project Management"
            >
              <BrandMark />
              <div className="min-w-0 leading-tight">
                <span className="font-display block truncate text-[15.5px] font-bold tracking-[-0.02em] text-white">
                  DCS
                </span>
                <span className="block truncate text-[11px] font-medium text-slate-400">
                  Project Management
                </span>
              </div>
            </Link>

            {!mobile && (
              <button
                type="button"
                onClick={toggleCollapsed}
                title="Collapse sidebar"
                aria-label="Collapse sidebar"
                className="flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-md text-slate-400 transition-colors duration-150 hover:bg-white/[0.07] hover:text-white"
              >
                <PanelLeftClose className="h-4 w-4" />
              </button>
            )}
          </>
        )}
      </div>

      {/* Primary create action (Admin & Instructional Designer) */}
      {canCreateProject && (
        <div className={cn("pt-3.5", isCompact ? "flex justify-center px-2" : "px-3.5")}>
          <Link
            href="/projects/new"
            title="New project"
            className={cn(
              "flex items-center justify-center gap-2 rounded-lg bg-[var(--brand)] font-medium text-white shadow-[0_1px_2px_rgba(0,0,0,0.3),inset_0_1px_0_rgba(255,255,255,0.18)] transition-colors duration-150 hover:bg-[var(--brand-hover)]",
              isCompact ? "h-9 w-9" : "h-9 w-full px-3 text-[13px]",
            )}
          >
            <Plus className="h-4 w-4 shrink-0" strokeWidth={2.25} />
            {!isCompact && <span>New project</span>}
          </Link>
        </div>
      )}

      {/* Grouped navigation */}
      <nav
        className={cn(
          "flex-1 overflow-y-auto py-4",
          isCompact ? "space-y-4 px-2.5" : "space-y-5 px-3",
        )}
      >
        {groupedNavItems.map(({ group, label, items }) => (
          <div key={group}>
            {!isCompact ? (
              <p className="mb-1.5 px-2.5 text-[11px] font-medium text-slate-500">
                {label}
              </p>
            ) : (
              <div className="mx-auto mb-2 h-px w-6 bg-white/[0.07]" />
            )}

            <div className="space-y-0.5">
              {items.map((item) => {
                const Icon = item.icon;
                const baseHref = item.href.split("?")[0];
                const isActive =
                  baseHref === "/"
                    ? pathname === "/"
                    : pathname === baseHref || pathname.startsWith(`${baseHref}/`);

                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    title={isCompact ? item.title : undefined}
                    aria-current={isActive ? "page" : undefined}
                    className={cn(
                      "group relative flex items-center rounded-lg text-[13.5px] font-medium transition-colors duration-150",
                      isCompact
                        ? "h-10 justify-center px-0"
                        : "gap-2.5 px-2.5 py-2",
                      isActive
                        ? "bg-white/[0.09] text-white"
                        : "text-slate-400 hover:bg-white/[0.05] hover:text-slate-100",
                    )}
                  >
                    {/* Crisp left accent bar on active route */}
                    {isActive && (
                      <span
                        aria-hidden
                        className="absolute left-0 top-2 bottom-2 w-[3px] rounded-r-full bg-[var(--brand)]"
                      />
                    )}
                    <Icon
                      className={cn(
                        "h-[17px] w-[17px] shrink-0 transition-colors duration-150",
                        isActive
                          ? "text-blue-400"
                          : "text-slate-500 group-hover:text-slate-300",
                      )}
                      strokeWidth={isActive ? 2.1 : 1.85}
                    />
                    {!isCompact && <span className="truncate">{item.title}</span>}
                  </Link>
                );
              })}
            </div>
          </div>
        ))}
      </nav>

      {/* Bottom account footer */}
      <div
        className={cn(
          "shrink-0 border-t border-white/[0.07] bg-white/[0.02]",
          isCompact ? "p-2.5" : "p-3",
        )}
      >
        {isCompact ? (
          <div className="flex flex-col items-center gap-2">
            <span
              title={userName ? `${userName}${role ? ` (${role})` : ""}` : "Signed in"}
              className="flex h-8 w-8 items-center justify-center rounded-full bg-blue-500/15 text-xs font-semibold text-blue-200 ring-1 ring-blue-400/25"
            >
              {getInitials(userName)}
            </span>
            <button
              type="button"
              onClick={handleLogout}
              title="Sign out"
              aria-label="Sign out"
              className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg text-slate-400 transition-colors duration-150 hover:bg-white/[0.08] hover:text-white"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        ) : (
          <div className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-blue-500/15 text-xs font-semibold text-blue-200 ring-1 ring-blue-400/25">
              {getInitials(userName)}
            </span>
            <div className="min-w-0 flex-1 leading-tight">
              <p className="truncate text-[13px] font-medium text-white">
                {userName || "Team member"}
              </p>
              <p className="truncate text-[11px] text-slate-400">
                {role || "Signed in"}
              </p>
            </div>
            <button
              type="button"
              onClick={handleLogout}
              title="Sign out"
              aria-label="Sign out"
              className="flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-lg text-slate-400 transition-colors duration-150 hover:bg-white/[0.08] hover:text-white"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        )}
      </div>
    </aside>
  );
}
