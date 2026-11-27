// src/components/AdminSidebar.tsx
'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  BookOpen,
  Building2,
  CalendarRange,
  LayoutGrid,
  Palette,
  School,
  Settings2,
  Users,
} from 'lucide-react';
import { cn } from '@/lib/utils';

type AdminSidebarProps = {
  userRole?: string | null;
  activeYearName?: string | null;
  pendingUsersCount?: number;
  duplicateContactsCount?: number;
};

type NavItem = {
  href: string;
  label: string;
  shortLabel: string;
  icon: React.ComponentType<{ className?: string }>;
  adminOnly?: boolean;
  exact?: boolean;
  badge?: { text: string; tone: 'brand' | 'amber' | 'red' | 'slate' } | null;
};

export default function AdminSidebar({
  userRole,
  activeYearName,
  pendingUsersCount = 0,
  duplicateContactsCount = 0,
}: AdminSidebarProps) {
  const pathname = usePathname();
  const isAdmin = userRole === 'Admin';

  const groups: { title: string; items: NavItem[] }[] = [
    {
      title: 'Workspace',
      items: [
        {
          href: '/admin',
          label: 'Overview',
          shortLabel: 'Overview',
          icon: LayoutGrid,
          exact: true,
        },
        {
          href: '/admin/academic-years',
          label: 'Academic Years & Terms',
          shortLabel: 'Years & Terms',
          icon: CalendarRange,
          badge: activeYearName
            ? { text: activeYearName, tone: 'brand' }
            : { text: 'Not set', tone: 'red' },
        },
        {
          href: '/admin/design-types',
          label: 'Graphic Design Types',
          shortLabel: 'Design Types',
          icon: Palette,
          adminOnly: true,
        },
      ],
    },
    {
      title: 'Directory & Structure',
      items: [
        {
          href: '/admin/faculties',
          label: 'Faculties & Programs',
          shortLabel: 'Faculties & Prodi',
          icon: School,
        },
        {
          href: '/admin/university-units',
          label: 'University Units',
          shortLabel: 'Units',
          icon: Building2,
          adminOnly: true,
        },
        {
          href: '/admin/lecturers',
          label: 'Lecturers & Contacts',
          shortLabel: 'Contacts',
          icon: BookOpen,
          badge:
            duplicateContactsCount > 0
              ? { text: `${duplicateContactsCount} dup`, tone: 'amber' }
              : null,
        },
      ],
    },
    {
      title: 'Team & Access',
      items: [
        {
          href: '/admin/users',
          label: 'Manage Users',
          shortLabel: 'Users',
          icon: Users,
          adminOnly: true,
          badge:
            pendingUsersCount > 0
              ? { text: `${pendingUsersCount} pending`, tone: 'red' }
              : null,
        },
      ],
    },
  ];

  const visibleGroups = groups
    .map(g => ({
      ...g,
      items: g.items.filter(item => !item.adminOnly || isAdmin),
    }))
    .filter(g => g.items.length > 0);

  const allVisibleItems = visibleGroups.flatMap(g => g.items);

  const isLinkActive = (item: NavItem) =>
    item.exact ? pathname === item.href : pathname.startsWith(item.href);

  const badgeToneClass = (tone: 'brand' | 'amber' | 'red' | 'slate') => {
    switch (tone) {
      case 'brand':
        return 'border-[var(--brand-border)] bg-[var(--brand-soft)] text-[color:var(--brand-ink)]';
      case 'amber':
        return 'border-amber-200 bg-amber-50 text-amber-800';
      case 'red':
        return 'border-red-200 bg-red-50 text-red-700';
      default:
        return 'border-slate-200 bg-slate-100 text-slate-600';
    }
  };

  return (
    <>
      {/* Mobile / tablet horizontal nav bar */}
      <div className="border-b border-slate-200/90 bg-white px-4 py-2.5 lg:hidden">
        <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
          {allVisibleItems.map(item => {
            const Icon = item.icon;
            const active = isLinkActive(item);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  'inline-flex shrink-0 items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors',
                  active
                    ? 'border border-[var(--brand-border)] bg-[var(--brand-soft)] text-[color:var(--brand-ink)]'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900',
                )}
              >
                <Icon className="h-3.5 w-3.5 shrink-0" />
                <span>{item.shortLabel}</span>
                {item.badge && (
                  <span
                    className={cn(
                      'rounded-full border px-1.5 py-0.5 text-[10px] font-semibold leading-none',
                      badgeToneClass(item.badge.tone),
                    )}
                  >
                    {item.badge.text}
                  </span>
                )}
              </Link>
            );
          })}
        </div>
      </div>

      {/* Desktop sticky sidebar */}
      <aside className="hidden w-68 shrink-0 flex-col border-r border-slate-200/90 bg-white lg:flex">
        <div className="sticky top-14 flex flex-col gap-5 p-5">
          <div className="flex items-center gap-2.5 border-b border-slate-100 pb-4">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl border border-[var(--brand-border)] bg-[var(--brand-soft)] text-[color:var(--brand)] shadow-2xs">
              <Settings2 className="h-4.5 w-4.5" />
            </span>
            <div>
              <h2 className="text-sm font-bold tracking-tight text-slate-900">Admin Console</h2>
              <p className="text-xs text-slate-500">
                {isAdmin ? 'Full admin access' : 'Directory management'}
              </p>
            </div>
          </div>

          <nav className="space-y-5" aria-label="Admin sections">
            {visibleGroups.map(group => (
              <div key={group.title}>
                <p className="mb-1.5 px-2.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  {group.title}
                </p>
                <ul className="space-y-1">
                  {group.items.map(item => {
                    const Icon = item.icon;
                    const active = isLinkActive(item);
                    return (
                      <li key={item.href}>
                        <Link
                          href={item.href}
                          className={cn(
                            'group flex items-center justify-between gap-2 rounded-xl px-2.5 py-2 text-sm font-medium transition-all',
                            active
                              ? 'bg-[var(--brand-soft)] font-semibold text-[color:var(--brand-ink)] ring-1 ring-[var(--brand-border)]'
                              : 'text-slate-600 hover:bg-slate-100/80 hover:text-slate-900',
                          )}
                        >
                          <span className="flex min-w-0 items-center gap-2.5">
                            <Icon
                              className={cn(
                                'h-4 w-4 shrink-0 transition-colors',
                                active
                                  ? 'text-[color:var(--brand)]'
                                  : 'text-slate-400 group-hover:text-slate-600',
                              )}
                            />
                            <span className="truncate">{item.label}</span>
                          </span>
                          {item.badge && (
                            <span
                              className={cn(
                                'shrink-0 rounded-full border px-2 py-0.5 text-[10px] font-semibold leading-none',
                                badgeToneClass(item.badge.tone),
                              )}
                            >
                              {item.badge.text}
                            </span>
                          )}
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              </div>
            ))}
          </nav>
        </div>
      </aside>
    </>
  );
}
