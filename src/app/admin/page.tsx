// src/app/admin/page.tsx
import Link from 'next/link';
import {
  AlertTriangle,
  ArrowRight,
  BookOpen,
  Building2,
  CalendarRange,
  CheckCircle2,
  Palette,
  School,
  Users,
} from 'lucide-react';
import { createClient } from '@/lib/supabase/server';
import { findDuplicateLecturerGroups } from '@/lib/normalize';
import { TYPE } from '@/components/projects/FormPrimitives';
import { cn } from '@/lib/utils';

export const revalidate = 0;

type AccentTone = 'brand' | 'indigo' | 'violet' | 'emerald' | 'sky' | 'amber';

const ICON_TONE: Record<AccentTone, string> = {
  brand: 'border-[var(--brand-border)] bg-[var(--brand-soft)] text-[color:var(--brand)]',
  indigo: 'border-indigo-200 bg-indigo-50 text-indigo-600',
  violet: 'border-violet-200 bg-violet-50 text-violet-600',
  emerald: 'border-emerald-200 bg-emerald-50 text-emerald-600',
  sky: 'border-sky-200 bg-sky-50 text-sky-600',
  amber: 'border-amber-200 bg-amber-50 text-amber-600',
};

type AdminSection = {
  title: string;
  href: string;
  icon: React.ComponentType<{ className?: string }>;
  tone: AccentTone;
  description: string;
  countLabel?: string;
  adminOnly?: boolean;
  badge?: { label: string; tone: 'brand' | 'amber' | 'red' | 'slate' } | null;
};

export default async function AdminPage() {
  const supabase = await createClient();

  const [
    { data: { user } },
    { data: profiles },
    { data: activeYear },
    { count: facultiesCount },
    { count: prodiCount },
    unitsRes,
    designTypesRes,
    lecturersRes,
  ] = await Promise.all([
    supabase.auth.getUser(),
    supabase.from('profiles').select('id, role, is_active'),
    supabase.from('academic_years').select('name').eq('is_active', true).maybeSingle(),
    supabase.from('faculties').select('*', { count: 'exact', head: true }),
    supabase.from('prodi').select('*', { count: 'exact', head: true }),
    supabase.from('university_units').select('*', { count: 'exact', head: true }),
    supabase.from('design_types').select('*', { count: 'exact', head: true }),
    supabase.from('lecturers').select('id, name, email, is_active'),
  ]);

  const userRole = profiles?.find(p => p.id === user?.id)?.role ?? null;
  const isAdmin = userRole === 'Admin';
  const pendingCount = (profiles ?? []).filter(p => !p.role).length;
  const activeStaffCount = (profiles ?? []).filter(p => Boolean(p.role) && p.is_active !== false).length;

  type BasicLecturer = { id: number; name: string; email: string | null; is_active?: boolean | null };
  const rawLecturers: BasicLecturer[] = lecturersRes.error
    ? ((await supabase.from('lecturers').select('id, name, email')).data ?? [])
    : ((lecturersRes.data ?? []) as BasicLecturer[]);
  const activeContacts = rawLecturers.filter(l => l.is_active !== false);
  const archivedContactsCount = rawLecturers.length - activeContacts.length;
  const duplicateGroupsCount = findDuplicateLecturerGroups(activeContacts).length;

  const unitsCount = unitsRes.error ? null : unitsRes.count ?? 0;
  const designTypesCount = designTypesRes.error ? null : designTypesRes.count ?? 0;

  const adminSections: AdminSection[] = [
    {
      title: 'Academic Years & Terms',
      href: '/admin/academic-years',
      icon: CalendarRange,
      tone: 'brand',
      description: activeYear
        ? `Currently reporting on ${activeYear.name}. Manage terms and switch the active academic year.`
        : 'No active academic year set — every page is showing all-time figures.',
      badge: activeYear
        ? { label: `Active: ${activeYear.name}`, tone: 'brand' }
        : { label: 'Not set', tone: 'red' },
    },
    {
      title: 'Manage Users',
      href: '/admin/users',
      icon: Users,
      tone: 'indigo',
      description: 'Approve signups, assign team roles, set default specialties, or deactivate former staff.',
      countLabel: `${activeStaffCount} active staff`,
      adminOnly: true,
      badge:
        pendingCount > 0 ? { label: `${pendingCount} Pending`, tone: 'red' } : null,
    },
    {
      title: 'Lecturers & Contacts',
      href: '/admin/lecturers',
      icon: BookOpen,
      tone: 'emerald',
      description:
        'Unified directory of faculty lecturers and university unit contacts. Merge duplicates or archive retired staff.',
      countLabel:
        archivedContactsCount > 0
          ? `${activeContacts.length} active · ${archivedContactsCount} archived`
          : `${activeContacts.length} active contacts`,
      badge:
        duplicateGroupsCount > 0
          ? { label: `${duplicateGroupsCount} duplicate ${duplicateGroupsCount === 1 ? 'group' : 'groups'}`, tone: 'amber' }
          : null,
    },
    {
      title: 'Faculties & Programs',
      href: '/admin/faculties',
      icon: School,
      tone: 'violet',
      description:
        'Manage UPH academic faculties, short names, and study programs (Prodi) — including moving programs between faculties.',
      countLabel: `${facultiesCount ?? 0} faculties · ${prodiCount ?? 0} programs`,
    },
    {
      title: 'University Units',
      href: '/admin/university-units',
      icon: Building2,
      tone: 'sky',
      description: 'Manage non-faculty UPH departments and offices (CTL, Library, Registrar, Chapel, etc.).',
      countLabel: unitsCount != null ? `${unitsCount} units` : 'Built-in defaults',
      adminOnly: true,
    },
    {
      title: 'Graphic Design Types',
      href: '/admin/design-types',
      icon: Palette,
      tone: 'amber',
      description: 'Configure Poster, Flyer, Newsletter, and other Graphic Design subcategories.',
      countLabel: designTypesCount != null ? `${designTypesCount} types` : 'Built-in defaults',
      adminOnly: true,
    },
  ];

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
    <div className="space-y-7">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-slate-200/90 pb-5">
        <div>
          <h1 className={TYPE.pageTitle}>Admin Settings</h1>
          <p className={cn('mt-1.5', TYPE.pageSubtitle)}>
            Manage academic structure, directories, design options, and team access.
          </p>
        </div>
        {activeYear && (
          <Link
            href="/admin/academic-years"
            className="inline-flex items-center gap-2 rounded-full border border-[var(--brand-border)] bg-[var(--brand-soft)] px-3.5 py-1.5 text-sm font-semibold text-[color:var(--brand-ink)] shadow-2xs transition-colors hover:bg-[var(--brand-muted)]"
          >
            <span className="h-2 w-2 rounded-full bg-[var(--brand)]" aria-hidden />
            Active year: {activeYear.name}
          </Link>
        )}
      </div>

      {/* System Health Snapshot Strip */}
      <div className="overflow-hidden rounded-2xl border border-slate-300/80 bg-white shadow-sm">
        <div className="grid grid-cols-1 divide-y divide-slate-200/80 sm:grid-cols-2 sm:divide-y-0 lg:grid-cols-4 lg:divide-x">
          <div className="px-5 py-4">
            <p className={TYPE.metaLabel}>Reporting Scope</p>
            <p className="mt-1 text-base font-bold text-slate-900">
              {activeYear ? activeYear.name : 'All-Time'}
            </p>
            <p className={cn('mt-0.5 text-xs', activeYear ? 'text-slate-500' : 'font-medium text-amber-700')}>
              {activeYear ? 'Active academic year' : 'No active year selected'}
            </p>
          </div>

          <div className="px-5 py-4 sm:border-l sm:border-slate-200/80 lg:border-l-0">
            <p className={TYPE.metaLabel}>Team Accounts</p>
            <p className="mt-1 text-base font-bold tabular-nums text-slate-900">
              {activeStaffCount} Active
            </p>
            <p
              className={cn(
                'mt-0.5 text-xs',
                pendingCount > 0 ? 'font-semibold text-red-600' : 'text-slate-500',
              )}
            >
              {pendingCount > 0
                ? `${pendingCount} awaiting role approval`
                : 'No pending signups'}
            </p>
          </div>

          <div className="px-5 py-4 sm:border-t sm:border-slate-200/80 lg:border-t-0">
            <p className={TYPE.metaLabel}>UPH Structure</p>
            <p className="mt-1 text-base font-bold tabular-nums text-slate-900">
              {facultiesCount ?? 0} Faculties · {unitsCount ?? 0} Units
            </p>
            <p className="mt-0.5 text-xs text-slate-500">
              {prodiCount ?? 0} study programs configured
            </p>
          </div>

          <div className="px-5 py-4 sm:border-l sm:border-t sm:border-slate-200/80 lg:border-l-0 lg:border-t-0">
            <p className={TYPE.metaLabel}>Directory Health</p>
            <p className="mt-1 flex items-center gap-1.5 text-base font-bold tabular-nums text-slate-900">
              {activeContacts.length} Contacts
            </p>
            {duplicateGroupsCount > 0 ? (
              <Link
                href="/admin/lecturers"
                className="mt-0.5 inline-flex items-center gap-1 text-xs font-semibold text-amber-700 hover:underline"
              >
                <AlertTriangle className="h-3.5 w-3.5" />
                {duplicateGroupsCount} potential duplicate{' '}
                {duplicateGroupsCount === 1 ? 'group' : 'groups'}
              </Link>
            ) : (
              <p className="mt-0.5 inline-flex items-center gap-1 text-xs font-medium text-emerald-700">
                <CheckCircle2 className="h-3.5 w-3.5" />
                No duplicates detected
              </p>
            )}
          </div>
        </div>
      </div>

      {/* Section Cards */}
      <div className="grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-3">
        {adminSections
          .filter(section => !section.adminOnly || isAdmin)
          .map(section => {
            const Icon = section.icon;
            return (
              <Link
                key={section.href}
                href={section.href}
                className="group flex flex-col justify-between rounded-2xl border border-slate-300/80 bg-white p-5 shadow-sm transition-all hover:-translate-y-0.5 hover:border-[var(--brand-border)] hover:shadow-md"
              >
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <span
                      className={cn(
                        'flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border shadow-2xs',
                        ICON_TONE[section.tone],
                      )}
                    >
                      <Icon className="h-5 w-5" />
                    </span>
                    {section.badge && (
                      <span
                        className={cn(
                          'rounded-full border px-2.5 py-0.5 text-xs font-semibold',
                          badgeToneClass(section.badge.tone),
                        )}
                      >
                        {section.badge.label}
                      </span>
                    )}
                  </div>

                  <h2 className="mt-4 text-base font-semibold tracking-tight text-slate-900 group-hover:text-[color:var(--brand-ink)]">
                    {section.title}
                  </h2>
                  <p className="mt-1 text-sm leading-relaxed text-slate-500">
                    {section.description}
                  </p>
                </div>

                <div className="mt-5 flex items-center justify-between border-t border-slate-100 pt-3.5 text-xs font-semibold">
                  <span className="text-slate-500">{section.countLabel || 'Configure'}</span>
                  <span className="inline-flex items-center gap-1 text-[color:var(--brand)] transition-transform group-hover:translate-x-0.5">
                    Open
                    <ArrowRight className="h-3.5 w-3.5" />
                  </span>
                </div>
              </Link>
            );
          })}
      </div>
    </div>
  );
}
