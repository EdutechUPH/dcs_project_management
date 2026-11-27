'use client';

import { useMemo, useState } from 'react';
import { AlertCircle, Archive, Search, Users, X } from 'lucide-react';
import { type Profile } from '@/lib/types';
import { FIELD_INPUT_CLASS, FormSectionCard } from '@/components/projects/FormPrimitives';
import { cn } from '@/lib/utils';
import { PendingUserRow } from './PendingUserRow';
import { UserRow } from './UserRow';

type RoleFilter = 'all' | 'Digital Content Specialist' | 'Instructional Designer' | 'Admin';

export function UsersDirectory({
  pendingUsers,
  activeUsers,
  deactivatedUsers,
  specialtyCounts,
}: {
  pendingUsers: Profile[];
  activeUsers: Profile[];
  deactivatedUsers: Profile[];
  specialtyCounts: Record<string, number>;
}) {
  const [query, setQuery] = useState('');
  const [roleFilter, setRoleFilter] = useState<RoleFilter>('all');

  const filteredActive = useMemo(() => {
    const q = query.trim().toLowerCase();
    return activeUsers.filter(u => {
      if (roleFilter !== 'all' && u.role !== roleFilter) return false;
      if (!q) return true;
      return (
        u.full_name?.toLowerCase().includes(q) ||
        u.email?.toLowerCase().includes(q) ||
        u.role?.toLowerCase().includes(q) ||
        u.default_project_role?.toLowerCase().includes(q)
      );
    });
  }, [activeUsers, query, roleFilter]);

  const roleTabs: { id: RoleFilter; label: string; count: number }[] = [
    { id: 'all', label: 'All Staff', count: activeUsers.length },
    {
      id: 'Digital Content Specialist',
      label: 'DCS',
      count: activeUsers.filter(u => u.role === 'Digital Content Specialist').length,
    },
    {
      id: 'Instructional Designer',
      label: 'ID',
      count: activeUsers.filter(u => u.role === 'Instructional Designer').length,
    },
    {
      id: 'Admin',
      label: 'Admins',
      count: activeUsers.filter(u => u.role === 'Admin').length,
    },
  ];

  return (
    <div className="space-y-6">
      {/* Pending Requests */}
      {pendingUsers.length > 0 && (
        <div className="overflow-hidden rounded-2xl border border-amber-300 bg-white shadow-sm">
          <div className="flex items-center gap-2.5 border-b border-amber-200 bg-amber-50/90 px-6 py-4">
            <AlertCircle className="h-5 w-5 text-amber-600" />
            <div>
              <h2 className="text-base font-semibold text-amber-950">
                Pending Access Requests ({pendingUsers.length})
              </h2>
              <p className="text-xs text-amber-800">
                Approve a signup by assigning their workspace role, or reject unknown requests.
              </p>
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-amber-200/70">
              <thead className="bg-amber-50/40">
                <tr>
                  <th className="px-5 py-3 text-left text-xs font-semibold uppercase tracking-wide text-amber-800">
                    Name / Email
                  </th>
                  <th className="px-5 py-3 text-left text-xs font-semibold uppercase tracking-wide text-amber-800">
                    Status
                  </th>
                  <th className="px-5 py-3 text-right text-xs font-semibold uppercase tracking-wide text-amber-800">
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-amber-100">
                {pendingUsers.map(profile => (
                  <PendingUserRow key={profile.id} profile={profile} />
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Active Staff */}
      <FormSectionCard
        icon={<Users className="h-4.5 w-4.5" />}
        title="Active Staff"
        description="Default Specialty auto-suggests a sole specialist on new projects when matching services are selected. If 2+ staff share a specialty, it stays manual."
        accent="indigo"
        badge={`${filteredActive.length} of ${activeUsers.length}`}
        compact
      >
        <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap items-center gap-1.5">
            {roleTabs.map(tab => {
              const selected = roleFilter === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setRoleFilter(tab.id)}
                  className={cn(
                    'inline-flex cursor-pointer items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-all',
                    selected
                      ? 'border-[var(--brand)] bg-[var(--brand-soft)] text-[color:var(--brand-ink)] shadow-2xs'
                      : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:text-slate-900',
                  )}
                >
                  <span>{tab.label}</span>
                  <span
                    className={cn(
                      'rounded-full px-1.5 py-0.5 text-[10px] font-bold tabular-nums leading-none',
                      selected
                        ? 'bg-white text-[color:var(--brand-ink)]'
                        : 'bg-slate-100 text-slate-600',
                    )}
                  >
                    {tab.count}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="relative sm:w-64">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={query}
              onChange={e => setQuery(e.target.value)}
              placeholder="Search name or email…"
              className={cn(FIELD_INPUT_CLASS, 'h-9 py-1.5 pl-9 pr-8 text-sm')}
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                aria-label="Clear search"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-0.5 text-slate-400 hover:text-slate-700"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>

        <div className="overflow-x-auto rounded-xl border border-slate-200/90">
          <table className="min-w-full divide-y divide-slate-200/80">
            <thead className="bg-slate-50/80">
              <tr>
                <th className="px-5 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                  Name / Email
                </th>
                <th className="px-5 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                  Role
                </th>
                <th className="px-5 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                  Default Specialty
                </th>
                <th className="px-5 py-3 text-right text-xs font-semibold uppercase tracking-wide text-slate-500">
                  Actions
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200/80 bg-white">
              {filteredActive.map(profile => (
                <UserRow
                  key={profile.id}
                  profile={profile}
                  specialtyCount={
                    profile.default_project_role
                      ? specialtyCounts[profile.default_project_role] || 0
                      : 0
                  }
                />
              ))}
              {filteredActive.length === 0 && (
                <tr>
                  <td colSpan={4} className="px-5 py-8 text-center text-sm text-slate-500">
                    No active staff match your filter.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </FormSectionCard>

      {/* Deactivated / Former Staff */}
      {deactivatedUsers.length > 0 && (
        <FormSectionCard
          icon={<Archive className="h-4.5 w-4.5" />}
          title="Former / Deactivated Staff"
          description="Login is blocked and they are hidden from new project pickers. All historical projects, videos, and KPI reports remain intact."
          accent="slate"
          badge={`${deactivatedUsers.length} deactivated`}
          compact
        >
          <div className="overflow-x-auto rounded-xl border border-slate-200/90">
            <table className="min-w-full divide-y divide-slate-200/80">
              <thead className="bg-slate-50/80">
                <tr>
                  <th className="px-5 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                    Name / Email
                  </th>
                  <th className="px-5 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                    Former Role
                  </th>
                  <th className="px-5 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                    Status
                  </th>
                  <th className="px-5 py-3 text-right text-xs font-semibold uppercase tracking-wide text-slate-500">
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/80 bg-white">
                {deactivatedUsers.map(profile => (
                  <UserRow key={profile.id} profile={profile} specialtyCount={0} />
                ))}
              </tbody>
            </table>
          </div>
        </FormSectionCard>
      )}
    </div>
  );
}
