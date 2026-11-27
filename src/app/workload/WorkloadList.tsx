// src/app/workload/WorkloadList.tsx
'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import {
  AlertCircle,
  ArrowUpRight,
  Calendar,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Eye,
  FileBarChart2,
  Film,
  Search,
  Sparkles,
  Users,
  X,
} from 'lucide-react';
import { OutOfYearPill } from '@/components/insight/OutOfYearPill';
import { StatusBadge } from '@/components/insight/StatusBadge';
import { FIELD_INPUT_CLASS } from '@/components/projects/FormPrimitives';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  deadlineLabel,
  deadlineTone,
  formatDateShort,
  type ProjectDeadlineKind,
} from '@/lib/dates';
import { getCategoryConfig, type ProjectCategory } from '@/lib/project-categories';
import { roleTheme } from '@/lib/roles';
import { cn } from '@/lib/utils';

export type WorkloadVideoSummary = {
  id: number;
  title: string;
  status: string;
  isMine: boolean;
  hasRevision: boolean;
};

export type WorkloadProjectItem = {
  projectId: number;
  courseName: string;
  category: ProjectCategory;
  roles: string[];
  subtitle: string | null;
  deadlineKind: ProjectDeadlineKind;
  effectiveDueDate: string | null;
  daysLeft: number | null;
  overdueItemCount: number;
  outOfYearTerm: { term: string; direction: 'behind' | 'ahead' } | null;
  totalVideos: number;
  doneVideos: number;
  remainingVideos: number;
  myEditedRemaining: number;
  myEditedTotal: number;
  revisionCount: number;
  reviewCount: number;
  videos: WorkloadVideoSummary[];
};

export type WorkloadMember = {
  id: string;
  fullName: string;
  role: string;
  defaultSpecialty: string | null;
  isVideoEditor: boolean;
  loadTier: 'available' | 'active' | 'heavy';
  loadScore: number;
  ongoingCount: number;
  editorRemainingVideos: number;
  supportRemainingVideos: number;
  totalRemainingVideos: number;
  revisionVideos: number;
  reviewVideos: number;
  overdueProjects: number;
  projects: WorkloadProjectItem[];
};

type RoleFilter = 'all' | 'Digital Content Specialist' | 'Instructional Designer' | 'Admin';
type SortMode = 'lightest' | 'heaviest' | 'alpha';

function getInitials(name: string) {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map(word => word[0])
    .join('')
    .toUpperCase();
}

export default function WorkloadList({
  members,
  scopeName,
  isAdmin = false,
}: {
  members: WorkloadMember[];
  scopeName: string;
  isAdmin?: boolean;
}) {
  const [roleFilter, setRoleFilter] = useState<RoleFilter>('all');
  const [availableOnly, setAvailableOnly] = useState(false);
  const [sortMode, setSortMode] = useState<SortMode>('lightest');
  const [query, setQuery] = useState('');
  const [expandedKeys, setExpandedKeys] = useState<Set<string>>(() => new Set());

  const toggleExpand = (key: string) => {
    setExpandedKeys(prev => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const roleTabs: { id: RoleFilter; label: string; count: number }[] = useMemo(
    () => [
      { id: 'all', label: 'All Staff', count: members.length },
      {
        id: 'Digital Content Specialist',
        label: 'DCS',
        count: members.filter(m => m.role === 'Digital Content Specialist').length,
      },
      {
        id: 'Instructional Designer',
        label: 'Instructional Designers',
        count: members.filter(m => m.role === 'Instructional Designer').length,
      },
      {
        id: 'Admin',
        label: 'Admins',
        count: members.filter(m => m.role === 'Admin').length,
      },
    ],
    [members],
  );

  const filteredAndSorted = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = members.filter(m => {
      if (roleFilter !== 'all' && m.role !== roleFilter) return false;
      if (availableOnly && (!m.isVideoEditor || m.loadTier !== 'available')) return false;
      if (!q) return true;
      if (m.fullName.toLowerCase().includes(q)) return true;
      if (m.defaultSpecialty?.toLowerCase().includes(q)) return true;
      if (
        m.projects.some(
          p =>
            p.courseName.toLowerCase().includes(q) ||
            p.roles.some(r => r.toLowerCase().includes(q)) ||
            p.subtitle?.toLowerCase().includes(q),
        )
      ) {
        return true;
      }
      return false;
    });

    return [...list].sort((a, b) => {
      if (sortMode === 'lightest') {
        return a.loadScore - b.loadScore || a.fullName.localeCompare(b.fullName);
      }
      if (sortMode === 'heaviest') {
        return b.loadScore - a.loadScore || a.fullName.localeCompare(b.fullName);
      }
      return a.fullName.localeCompare(b.fullName);
    });
  }, [members, roleFilter, availableOnly, query, sortMode]);

  const sections = useMemo(() => {
    if (roleFilter !== 'all') {
      return [{ label: roleFilter === 'Admin' ? 'Admins' : `${roleFilter}s`, items: filteredAndSorted }];
    }
    const groups = [
      {
        label: 'Digital Content Specialists',
        items: filteredAndSorted.filter(m => m.role === 'Digital Content Specialist'),
      },
      {
        label: 'Instructional Designers',
        items: filteredAndSorted.filter(m => m.role === 'Instructional Designer'),
      },
      {
        label: 'Admins',
        items: filteredAndSorted.filter(
          m => m.role !== 'Digital Content Specialist' && m.role !== 'Instructional Designer',
        ),
      },
    ];
    return groups.filter(g => g.items.length > 0);
  }, [filteredAndSorted, roleFilter]);

  const tierPill = (member: WorkloadMember) => {
    if (member.loadTier === 'available') {
      if (!member.isVideoEditor) {
        return (
          <span className="inline-flex items-center rounded-full border border-slate-200 bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold text-slate-600">
            0 Ongoing
          </span>
        );
      }
      return (
        <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700">
          <CheckCircle2 className="h-3 w-3" />
          Available
        </span>
      );
    }
    if (member.loadTier === 'heavy') {
      return (
        <span className="inline-flex items-center gap-1 rounded-full border border-amber-300 bg-amber-50 px-2.5 py-0.5 text-[11px] font-semibold text-amber-800">
          <AlertCircle className="h-3 w-3" />
          Heavy Load
        </span>
      );
    }
    return (
      <span className="inline-flex items-center rounded-full border border-[var(--brand-border)] bg-[var(--brand-soft)] px-2.5 py-0.5 text-[11px] font-semibold text-[color:var(--brand-ink)]">
        Active
      </span>
    );
  };

  return (
    <div className="space-y-6">
      {/* Toolbar */}
      <div className="flex flex-col gap-3 rounded-2xl border border-slate-300/80 bg-white p-4 shadow-sm lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-1.5">
          {roleTabs.map(tab => {
            const active = roleFilter === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setRoleFilter(tab.id)}
                className={cn(
                  'inline-flex cursor-pointer items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-all',
                  active
                    ? 'border-[var(--brand)] bg-[var(--brand-soft)] text-[color:var(--brand-ink)] shadow-2xs'
                    : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:text-slate-900',
                )}
              >
                <span>{tab.label}</span>
                <span
                  className={cn(
                    'rounded-full px-1.5 py-0.5 text-[10px] font-bold tabular-nums leading-none',
                    active ? 'bg-white text-[color:var(--brand-ink)]' : 'bg-slate-100 text-slate-600',
                  )}
                >
                  {tab.count}
                </span>
              </button>
            );
          })}

          <button
            type="button"
            onClick={() => setAvailableOnly(prev => !prev)}
            aria-pressed={availableOnly}
            className={cn(
              'inline-flex cursor-pointer items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-all',
              availableOnly
                ? 'border-emerald-500 bg-emerald-50 text-emerald-800 shadow-2xs'
                : 'border-slate-200 bg-white text-slate-600 hover:border-emerald-300 hover:text-emerald-700',
            )}
          >
            <CheckCircle2 className="h-3.5 w-3.5" />
            Available editors
          </button>
        </div>

        <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
          <div className="relative sm:w-64">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={query}
              onChange={e => setQuery(e.target.value)}
              placeholder="Search person or project…"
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

          <Select value={sortMode} onValueChange={v => setSortMode(v as SortMode)}>
            <SelectTrigger aria-label="Sort team members" className="h-9 w-full bg-white text-xs font-semibold sm:w-[175px]">
              <SelectValue />
            </SelectTrigger>
            <SelectContent align="end">
              <SelectItem value="lightest">Lightest load first</SelectItem>
              <SelectItem value="heaviest">Heaviest load first</SelectItem>
              <SelectItem value="alpha">Name (A–Z)</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>

      {/* Member Sections */}
      {sections.length === 0 ? (
        <div className="rounded-2xl border-2 border-dashed border-slate-300/80 bg-white px-6 py-12 text-center">
          <Users className="mx-auto h-7 w-7 text-slate-300" />
          <p className="mt-2 text-sm font-semibold text-slate-700">
            No team members match your filter
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Try clearing the search or switching filters (current scope: {scopeName}).
          </p>
        </div>
      ) : (
        <div className="space-y-8">
          {sections.map(section => (
            <section key={section.label} className="space-y-4">
              <div className="flex items-center gap-2.5">
                <h2 className="text-lg font-bold tracking-tight text-slate-900">
                  {section.label}
                </h2>
                <span className="rounded-full border border-slate-200 bg-white px-2.5 py-0.5 text-xs font-semibold tabular-nums text-slate-600 shadow-2xs">
                  {section.items.length}
                </span>
              </div>

              <div className="grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-3">
                {section.items.map(member => {
                  const theme = roleTheme(member.role);
                  return (
                    <article
                      key={member.id}
                      className="flex flex-col overflow-hidden rounded-2xl border border-slate-300/80 bg-white shadow-sm transition-shadow hover:shadow-md"
                    >
                      {/* Person Header */}
                      <div className="flex items-start justify-between gap-3 border-b border-slate-200/80 bg-slate-50/75 px-5 py-4">
                        <div className="flex min-w-0 items-center gap-3">
                          <span
                            className={cn(
                              'flex h-10 w-10 shrink-0 items-center justify-center rounded-full border text-sm font-bold',
                              theme.headingClass,
                            )}
                          >
                            {getInitials(member.fullName)}
                          </span>
                          <div className="min-w-0">
                            <h3 className="truncate text-[15px] font-semibold text-slate-900">
                              {member.fullName}
                            </h3>
                            <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-slate-500">
                              <span>{member.role}</span>
                              {member.defaultSpecialty && (
                                <span className="inline-flex items-center gap-0.5 rounded bg-slate-200/70 px-1.5 py-0.25 text-[10px] font-medium text-slate-700">
                                  <Sparkles className="h-2.5 w-2.5" />
                                  {member.defaultSpecialty}
                                </span>
                              )}
                            </div>
                          </div>
                        </div>

                        <div className="flex shrink-0 flex-col items-end gap-1.5">
                          {tierPill(member)}
                          <div className="flex items-center gap-2.5 text-[11px] font-semibold text-slate-500">
                            {isAdmin && (
                              <Link
                                href={`/my-projects?as=${member.id}`}
                                className="inline-flex items-center gap-1 transition-colors hover:text-[color:var(--brand)]"
                              >
                                <Eye className="h-3 w-3" />
                                Queue
                              </Link>
                            )}
                            <Link
                              href={`/reports?member=${member.id}`}
                              className="inline-flex items-center gap-1 transition-colors hover:text-[color:var(--brand)]"
                            >
                              <FileBarChart2 className="h-3 w-3" />
                              Report
                            </Link>
                          </div>
                        </div>
                      </div>

                      {/* Load Breakdown Strip */}
                      <div className="grid grid-cols-3 divide-x divide-slate-200/80 border-b border-slate-200/80 bg-white text-center">
                        <div className="px-3 py-2.5">
                          <p className="text-base font-bold tabular-nums text-slate-900">
                            {member.ongoingCount}
                          </p>
                          <p className="text-[11px] font-medium text-slate-500">
                            {member.ongoingCount === 1 ? 'Project' : 'Projects'}
                          </p>
                        </div>
                        <div className="px-3 py-2.5">
                          <p className="text-base font-bold tabular-nums text-slate-900">
                            {member.editorRemainingVideos > 0
                              ? member.editorRemainingVideos
                              : member.totalRemainingVideos}
                          </p>
                          <p className="text-[11px] font-medium text-slate-500">
                            {member.editorRemainingVideos > 0 ? 'Editing left' : 'Videos left'}
                          </p>
                        </div>
                        <div className="px-3 py-2.5">
                          <p
                            className={cn(
                              'text-base font-bold tabular-nums',
                              member.revisionVideos > 0
                                ? 'text-amber-700'
                                : member.overdueProjects > 0
                                  ? 'text-red-600'
                                  : 'text-slate-900',
                            )}
                          >
                            {member.revisionVideos > 0
                              ? member.revisionVideos
                              : member.overdueProjects}
                          </p>
                          <p className="text-[11px] font-medium text-slate-500">
                            {member.revisionVideos > 0 ? 'Revisions' : 'Overdue'}
                          </p>
                        </div>
                      </div>

                      {/* Ongoing Projects List */}
                      <div className="flex-1 space-y-2.5 bg-slate-50/40 p-4">
                        {member.projects.length === 0 ? (
                          <div
                            className={cn(
                              'flex h-full min-h-[112px] flex-col items-center justify-center rounded-xl border border-dashed px-4 py-6 text-center',
                              member.isVideoEditor
                                ? 'border-emerald-200 bg-emerald-50/40'
                                : 'border-slate-200 bg-white/70',
                            )}
                          >
                            {member.isVideoEditor ? (
                              <>
                                <CheckCircle2 className="h-5 w-5 text-emerald-600" />
                                <p className="mt-1.5 text-sm font-semibold text-emerald-900">
                                  Available for video editing
                                </p>
                                <p className="mt-0.5 text-xs text-emerald-700/80">
                                  0 ongoing projects in this scope
                                </p>
                              </>
                            ) : (
                              <>
                                <p className="text-sm font-semibold text-slate-700">
                                  No ongoing projects
                                </p>
                                <p className="mt-0.5 text-xs text-slate-500">
                                  0 active assignments in this scope
                                </p>
                              </>
                            )}
                          </div>
                        ) : (
                          member.projects.map(proj => {
                            const key = `${member.id}-${proj.projectId}`;
                            const isExpanded = expandedKeys.has(key);
                            const catCfg = getCategoryConfig(proj.category);
                            const tone = deadlineTone(proj.daysLeft);
                            const pct =
                              proj.totalVideos > 0
                                ? Math.round((proj.doneVideos / proj.totalVideos) * 100)
                                : 0;

                            return (
                              <div
                                key={key}
                                className="overflow-hidden rounded-xl border border-slate-200/90 bg-white transition-colors hover:border-slate-300"
                              >
                                <div
                                  role="button"
                                  tabIndex={0}
                                  onClick={() => toggleExpand(key)}
                                  onKeyDown={e => {
                                    if (e.key === 'Enter' || e.key === ' ') {
                                      e.preventDefault();
                                      toggleExpand(key);
                                    }
                                  }}
                                  className="cursor-pointer p-3"
                                >
                                  <div className="flex items-start justify-between gap-2">
                                    <div className="min-w-0 flex-1">
                                      <div className="flex items-center gap-1.5">
                                        <span
                                          className={cn(
                                            'h-2 w-2 shrink-0 rounded-full',
                                            catCfg.dotClass,
                                          )}
                                          title={catCfg.label}
                                          aria-hidden
                                        />
                                        <p className="truncate text-sm font-semibold text-slate-900">
                                          {proj.courseName}
                                        </p>
                                      </div>

                                      <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px] text-slate-500">
                                        <span>as {proj.roles.join(' · ')}</span>
                                        {proj.outOfYearTerm && (
                                          <OutOfYearPill value={proj.outOfYearTerm} />
                                        )}
                                      </div>
                                    </div>

                                    <div className="flex shrink-0 items-center gap-1.5">
                                      {proj.totalVideos > 0 ? (
                                        <span className="rounded-md border border-slate-200 bg-slate-50 px-1.5 py-0.5 text-[11px] font-semibold tabular-nums text-slate-700">
                                          {proj.doneVideos}/{proj.totalVideos}
                                        </span>
                                      ) : (
                                        <span
                                          className={cn(
                                            'rounded-md border px-1.5 py-0.5 text-[10px] font-semibold',
                                            catCfg.badgeClass,
                                          )}
                                        >
                                          {catCfg.shortLabel}
                                        </span>
                                      )}
                                      {isExpanded ? (
                                        <ChevronDown className="h-4 w-4 text-slate-400" />
                                      ) : (
                                        <ChevronRight className="h-4 w-4 text-slate-400" />
                                      )}
                                    </div>
                                  </div>

                                  {/* Mini Progress Bar (for video projects) */}
                                  {proj.totalVideos > 0 && (
                                    <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                                      <div
                                        className="h-full rounded-full bg-[var(--brand)] transition-all"
                                        style={{ width: `${pct}%` }}
                                      />
                                    </div>
                                  )}

                                  {/* Deadline & Revision badges */}
                                  <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[11px]">
                                    {proj.deadlineKind === 'all_items_done' ? (
                                      <span className="inline-flex items-center gap-1 font-semibold text-emerald-700">
                                        <CheckCircle2 className="h-3 w-3 shrink-0" />
                                        All videos done · awaiting feedback
                                      </span>
                                    ) : proj.deadlineKind === 'waiting_lecturer' ? (
                                      <span className="inline-flex items-center gap-1 font-semibold text-blue-700">
                                        <CheckCircle2 className="h-3 w-3 shrink-0" />
                                        Delivered · waiting on lecturer
                                      </span>
                                    ) : (
                                      <span
                                        className={cn(
                                          'inline-flex items-center gap-1 font-medium',
                                          tone === 'critical'
                                            ? 'text-red-600'
                                            : tone === 'warning'
                                              ? 'text-amber-700'
                                              : 'text-slate-500',
                                        )}
                                      >
                                        <Calendar className="h-3 w-3 shrink-0" />
                                        {proj.effectiveDueDate
                                          ? `${formatDateShort(proj.effectiveDueDate)} · ${deadlineLabel(proj.daysLeft)}${
                                              proj.deadlineKind === 'team_overdue' &&
                                              proj.overdueItemCount > 1
                                                ? ` (${proj.overdueItemCount} late)`
                                                : ''
                                            }`
                                          : 'No deadline'}
                                      </span>
                                    )}

                                    <div className="flex items-center gap-1.5">
                                      {proj.revisionCount > 0 && (
                                        <span className="rounded-full bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800">
                                          {proj.revisionCount} rev
                                        </span>
                                      )}
                                      {proj.reviewCount > 0 && (
                                        <span className="rounded-full bg-blue-50 px-1.5 py-0.5 text-[10px] font-semibold text-blue-700">
                                          {proj.reviewCount} review
                                        </span>
                                      )}
                                    </div>
                                  </div>
                                </div>

                                {/* Expanded Video Checklist */}
                                {isExpanded && (
                                  <div className="border-t border-slate-100 bg-slate-50/70 px-3 py-2.5">
                                    {proj.videos.length > 0 ? (
                                      <ul className="space-y-1.5">
                                        {proj.videos.map(v => (
                                          <li
                                            key={v.id}
                                            className="flex items-center justify-between gap-2 text-xs"
                                          >
                                            <span className="flex min-w-0 items-center gap-1.5 text-slate-700">
                                              <Film className="h-3 w-3 shrink-0 text-slate-400" />
                                              <span className="truncate" title={v.title}>
                                                {v.title}
                                              </span>
                                              {v.hasRevision && (
                                                <span className="shrink-0 rounded bg-amber-100 px-1 text-[10px] font-semibold text-amber-800">
                                                  Rev
                                                </span>
                                              )}
                                            </span>
                                            <StatusBadge
                                              status={v.status}
                                              className="shrink-0 text-[10px]"
                                            />
                                          </li>
                                        ))}
                                      </ul>
                                    ) : (
                                      <p className="text-xs text-slate-500">
                                        Tracked at project level (no video files).
                                      </p>
                                    )}

                                    <div className="mt-2.5 flex justify-end border-t border-slate-200/70 pt-2">
                                      <Link
                                        href={`/projects/${proj.projectId}`}
                                        className="inline-flex items-center gap-1 text-xs font-semibold text-[color:var(--brand)] hover:underline"
                                      >
                                        Open Project
                                        <ArrowUpRight className="h-3.5 w-3.5" />
                                      </Link>
                                    </div>
                                  </div>
                                )}
                              </div>
                            );
                          })
                        )}
                      </div>
                    </article>
                  );
                })}
              </div>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
