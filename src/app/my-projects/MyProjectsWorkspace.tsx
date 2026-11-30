// src/app/my-projects/MyProjectsWorkspace.tsx
'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  AlertCircle,
  AlertTriangle,
  ArrowUpRight,
  Calendar,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Eye,
  Film,
  FolderKanban,
  Headphones,
  RefreshCw,
  Search,
  X,
} from 'lucide-react';
import { DataTable } from '@/app/projects/data-table/data-table';
import { columns } from '@/app/projects/data-table/columns';
import { type Project } from '@/lib/types';
import { CATEGORY_FILTER_OPTIONS, normalizeCategory } from '@/lib/project-categories';
import { deadlineLabel, formatDateShort } from '@/lib/dates';
import { FIELD_INPUT_CLASS } from '@/components/projects/FormPrimitives';
import { SearchableSelect } from '@/components/ui/searchable-select';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { cn } from '@/lib/utils';

export type AttentionRevisionItem = {
  projectId: number;
  courseName: string;
  videoId: number;
  videoTitle: string;
  notes: string;
  isDirectEditor: boolean;
  isAudioRework?: boolean;
  revisionSource?: 'lecturer' | 'id' | 'admin' | null;
  revisionAuthorName?: string | null;
};

export type AttentionDeadlineItem = {
  projectId: number;
  courseName: string;
  dueDate: string;
  daysLeft: number;
  remainingVideos: number;
  hasSubsetMine?: boolean;
};

export type AttentionAudioItem = {
  projectId: number;
  courseName: string;
  pendingAudioCount: number;
  totalVideos: number;
};

export type AttentionMissingInfoItem = {
  projectId: number;
  courseName: string;
  videoId?: number;
  videoTitle?: string;
  missingLink?: boolean;
  missingDuration?: boolean;
  missingUnit?: boolean;
};

export type AttentionIdActionItem = {
  projectId: number;
  courseName: string;
  reviewCount: number;
  allDone: boolean;
  totalVideos: number;
};

export type ViewAsOption = {
  id: string;
  fullName: string;
  role: string;
  isSelf: boolean;
};

type StatusTab = 'ongoing' | 'pending' | 'completed' | 'all';
type SortMode = 'due_asc' | 'requested_desc' | 'alpha';

type MyProjectsWorkspaceProps = {
  isAdmin: boolean;
  viewingOther: boolean;
  targetName: string;
  targetId: string;
  selfId: string;
  viewAsOptions: ViewAsOption[];
  currentYearParam: string | null;
  ongoingProjects: Project[];
  pendingProjects: Project[];
  completedProjects: Project[];
  rolesByProjectId: Record<number, string[]>;
  revisionItems: AttentionRevisionItem[];
  urgentDeadlines: AttentionDeadlineItem[];
  audioQueueItems?: AttentionAudioItem[];
  missingInfoItems?: AttentionMissingInfoItem[];
  idActionItems?: AttentionIdActionItem[];
};

export default function MyProjectsWorkspace({
  isAdmin,
  viewingOther,
  targetName,
  targetId,
  selfId,
  viewAsOptions,
  currentYearParam,
  ongoingProjects,
  pendingProjects,
  completedProjects,
  rolesByProjectId,
  revisionItems,
  urgentDeadlines,
  audioQueueItems = [],
  missingInfoItems = [],
  idActionItems = [],
}: MyProjectsWorkspaceProps) {
  const router = useRouter();
  const [statusTab, setStatusTab] = useState<StatusTab>('ongoing');
  const [query, setQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [roleFilter, setRoleFilter] = useState<string>('all');
  const [sortMode, setSortMode] = useState<SortMode>('due_asc');

  const allProjects = useMemo(
    () => [...ongoingProjects, ...pendingProjects, ...completedProjects],
    [ongoingProjects, pendingProjects, completedProjects],
  );

  // Unique project roles held by this person across their projects
  const availableRoles = useMemo(() => {
    const set = new Set<string>();
    for (const roles of Object.values(rolesByProjectId)) {
      for (const r of roles) set.add(r);
    }
    return [...set].sort((a, b) => a.localeCompare(b));
  }, [rolesByProjectId]);

  const handleViewAsChange = (nextId: string) => {
    const params = new URLSearchParams();
    if (currentYearParam) params.set('year', currentYearParam);
    if (nextId && nextId !== selfId) params.set('as', nextId);
    const qs = params.toString();
    router.push(qs ? `/my-projects?${qs}` : '/my-projects');
  };

  const viewAsGroups = useMemo(() => {
    const groups = [
      {
        label: 'Digital Content Specialists',
        labelClassName: 'bg-blue-50/70 text-blue-800',
        role: 'Digital Content Specialist',
      },
      {
        label: 'Instructional Designers',
        labelClassName: 'bg-purple-50/70 text-purple-800',
        role: 'Instructional Designer',
      },
      {
        label: 'Admins',
        labelClassName: 'bg-amber-50/70 text-amber-800',
        role: 'Admin',
      },
    ];
    return groups
      .map(g => ({
        label: g.label,
        labelClassName: g.labelClassName,
        options: viewAsOptions
          .filter(o => o.role === g.role)
          .map(o => ({
            value: o.id,
            label: o.fullName,
            badge: o.isSelf ? 'You' : undefined,
          })),
      }))
      .filter(g => g.options.length > 0);
  }, [viewAsOptions]);

  const baseList = useMemo(() => {
    switch (statusTab) {
      case 'ongoing':
        return ongoingProjects;
      case 'pending':
        return pendingProjects;
      case 'completed':
        return completedProjects;
      case 'all':
        return allProjects;
    }
  }, [statusTab, ongoingProjects, pendingProjects, completedProjects, allProjects]);

  const filteredProjects = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = baseList.filter(p => {
      if (categoryFilter !== 'all' && normalizeCategory(p.project_category) !== categoryFilter) {
        return false;
      }
      if (roleFilter !== 'all') {
        const roles = rolesByProjectId[p.id] ?? [];
        if (!roles.includes(roleFilter)) return false;
      }
      if (!q) return true;
      if (p.course_name?.toLowerCase().includes(q)) return true;
      if (p.lecturers?.name?.toLowerCase().includes(q)) return true;
      if (p.requester_name?.toLowerCase().includes(q)) return true;
      if (p.prodi?.name?.toLowerCase().includes(q)) return true;
      if (p.faculties?.name?.toLowerCase().includes(q)) return true;
      return false;
    });

    return [...list].sort((a, b) => {
      if (sortMode === 'due_asc') {
        const da = a.due_date ? new Date(a.due_date).getTime() : Number.MAX_SAFE_INTEGER;
        const db = b.due_date ? new Date(b.due_date).getTime() : Number.MAX_SAFE_INTEGER;
        return da - db;
      }
      if (sortMode === 'requested_desc') {
        const ca = a.created_at ? new Date(a.created_at).getTime() : 0;
        const cb = b.created_at ? new Date(b.created_at).getTime() : 0;
        return cb - ca;
      }
      return (a.course_name || '').localeCompare(b.course_name || '');
    });
  }, [baseList, categoryFilter, roleFilter, rolesByProjectId, query, sortMode]);

  const tabs: { id: StatusTab; label: string; count: number }[] = [
    { id: 'ongoing', label: 'Ongoing', count: ongoingProjects.length },
    { id: 'pending', label: 'Pending / Parked', count: pendingProjects.length },
    { id: 'completed', label: 'Completed', count: completedProjects.length },
    { id: 'all', label: 'All', count: allProjects.length },
  ];

  const hasAttention =
    revisionItems.length > 0 ||
    urgentDeadlines.length > 0 ||
    audioQueueItems.length > 0 ||
    missingInfoItems.length > 0 ||
    idActionItems.length > 0;

  const overdueDeadlines = useMemo(
    () => urgentDeadlines.filter(item => item.daysLeft < 0),
    [urgentDeadlines],
  );
  const dueSoonDeadlines = useMemo(
    () => urgentDeadlines.filter(item => item.daysLeft >= 0),
    [urgentDeadlines],
  );

  const attentionCardCount =
    (revisionItems.length > 0 ? 1 : 0) +
    (overdueDeadlines.length > 0 ? 1 : 0) +
    (dueSoonDeadlines.length > 0 ? 1 : 0) +
    (audioQueueItems.length > 0 ? 1 : 0) +
    (missingInfoItems.length > 0 ? 1 : 0) +
    (idActionItems.length > 0 ? 1 : 0);

  return (
    <div className="space-y-6">
      {/* Admin "View as Team Member" Bar */}
      {isAdmin && viewAsOptions.length > 0 && (
        <div
          className={cn(
            'flex flex-col gap-3 rounded-2xl border p-4 shadow-[0_2px_10px_-3px_rgba(15,23,42,0.06)] sm:flex-row sm:items-center sm:justify-between',
            viewingOther
              ? 'border-[var(--brand-border)] bg-[var(--brand-soft)]'
              : 'border-slate-200/95 bg-white',
          )}
        >
          <div className="flex items-center gap-3">
            <span
              className={cn(
                'flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border',
                viewingOther
                  ? 'border-[var(--brand-border)] bg-white text-[color:var(--brand)]'
                  : 'border-slate-200 bg-slate-50 text-slate-600',
              )}
            >
              <Eye className="h-4.5 w-4.5" />
            </span>
            <div>
              <p
                className={cn(
                  'text-sm font-semibold',
                  viewingOther ? 'text-[color:var(--brand-ink)]' : 'text-slate-900',
                )}
              >
                {viewingOther
                  ? `Viewing as ${targetName}`
                  : 'Admin View-As Switcher'}
              </p>
              <p
                className={cn(
                  'text-xs',
                  viewingOther ? 'text-[color:var(--brand-ink)]/80' : 'text-slate-500',
                )}
              >
                {viewingOther
                  ? 'Viewing this team member’s assigned projects.'
                  : 'Switch to view any team member’s projects.'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 sm:shrink-0">
            <div className="w-full sm:w-64">
              <SearchableSelect
                size="sm"
                value={targetId}
                onChange={handleViewAsChange}
                groups={viewAsGroups}
                placeholder="Select team member…"
                searchPlaceholder="Search team member…"
                triggerClassName="bg-white h-9"
              />
            </div>
            {viewingOther && (
              <button
                type="button"
                onClick={() => handleViewAsChange(selfId)}
                className="inline-flex h-9 shrink-0 cursor-pointer items-center gap-1.5 rounded-lg border border-[var(--brand-border)] bg-white px-3 text-xs font-semibold text-[color:var(--brand-ink)] transition-colors hover:bg-slate-50"
              >
                Back to Mine
              </button>
            )}
          </div>
        </div>
      )}

      {/* Needs Attention Section (only rendered when revisions or urgent deadlines exist) */}
      {hasAttention && (
        <section className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {revisionItems.length > 0 && (
            <div className="rounded-2xl border border-amber-300/90 bg-amber-50/70 p-5 shadow-2xs">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-amber-950">
                  <RefreshCw className="h-4 w-4 text-amber-700" />
                  <h2 className="text-sm font-bold">
                    Revisions Requested ({revisionItems.length})
                  </h2>
                </div>
                <span className="rounded-full bg-amber-200/80 px-2 py-0.5 text-[11px] font-semibold text-amber-900">
                  {revisionItems.every(r => r.isAudioRework) ? 'Audio fix' : 'Needs editing'}
                </span>
              </div>

              <ul className="mt-3 space-y-2">
                {revisionItems.slice(0, 4).map(item => {
                  const isId = item.revisionSource === 'id';
                  const isAdmin = item.revisionSource === 'admin';
                  const sourceBadge = isId
                    ? {
                        label: item.revisionAuthorName ? `ID · ${item.revisionAuthorName}` : 'ID Feedback',
                        cls: 'border-purple-200 bg-purple-50 text-purple-800',
                      }
                    : isAdmin
                      ? {
                          label: item.revisionAuthorName ? `Admin · ${item.revisionAuthorName}` : 'Admin Feedback',
                          cls: 'border-indigo-200 bg-indigo-50 text-indigo-800',
                        }
                      : {
                          label: item.revisionAuthorName ? `Lecturer · ${item.revisionAuthorName}` : 'Lecturer / Requester',
                          cls: 'border-amber-200 bg-amber-50 text-amber-900',
                        };

                  return (
                    <li key={item.videoId}>
                      <Link
                        href={`/projects/${item.projectId}`}
                        className="group flex items-start justify-between gap-3 rounded-xl border border-amber-200/90 bg-white px-3.5 py-2.5 transition-colors hover:border-amber-400"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <Film className="h-3.5 w-3.5 shrink-0 text-amber-600" />
                            <p className="truncate text-sm font-semibold text-slate-900 group-hover:text-[color:var(--brand-ink)]">
                              {item.videoTitle}
                            </p>
                            <span
                              className={cn(
                                'rounded-full border px-2 py-0.5 text-[10.5px] font-semibold leading-none',
                                sourceBadge.cls,
                              )}
                            >
                              {sourceBadge.label}
                            </span>
                          </div>
                          <p className="mt-0.5 truncate text-xs text-slate-500">
                            {item.courseName}
                          </p>
                          <p className="mt-1 line-clamp-1 text-xs text-slate-700">
                            &ldquo;{item.notes}&rdquo;
                          </p>
                        </div>
                        <ArrowUpRight className="mt-0.5 h-4 w-4 shrink-0 text-slate-400 group-hover:text-[color:var(--brand)]" />
                      </Link>
                    </li>
                  );
                })}
              </ul>
              {revisionItems.length > 4 && (
                <p className="mt-2 text-xs font-medium text-amber-800">
                  +{revisionItems.length - 4} more videos awaiting revision
                </p>
              )}
            </div>
          )}

          {overdueDeadlines.length > 0 && (
            <div
              className={cn(
                'rounded-2xl border border-rose-200/95 bg-rose-50/65 p-5 shadow-[0_4px_14px_-4px_rgba(225,29,72,0.12),0_1px_3px_rgba(15,23,42,0.05)]',
                attentionCardCount === 1 && 'lg:col-span-2',
              )}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-rose-950">
                  <AlertCircle className="h-4 w-4 text-rose-600" />
                  <h2 className="text-sm font-bold">
                    Overdue ({overdueDeadlines.length})
                  </h2>
                </div>
                <span className="rounded-full bg-rose-100 px-2.5 py-0.5 text-[11px] font-semibold text-rose-800">
                  Past deadline
                </span>
              </div>

              <ul
                className={cn(
                  'mt-3 grid grid-cols-1 gap-2',
                  attentionCardCount === 1 && 'sm:grid-cols-2',
                )}
              >
                {overdueDeadlines.slice(0, 6).map(item => (
                  <li key={item.projectId}>
                    <Link
                      href={
                        item.hasSubsetMine
                          ? `/projects/${item.projectId}?mine=1`
                          : `/projects/${item.projectId}`
                      }
                      className="group flex items-center justify-between gap-3 rounded-xl border border-rose-200/80 bg-white px-3.5 py-2.5 shadow-2xs transition-all hover:border-rose-300 hover:shadow-xs"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-semibold text-slate-900 group-hover:text-[color:var(--brand-ink)]">
                          {item.courseName}
                        </p>
                        <p className="mt-0.5 flex items-center gap-1.5 text-xs text-slate-500">
                          <Calendar className="h-3 w-3 shrink-0" />
                          <span>{formatDateShort(item.dueDate)}</span>
                          {item.remainingVideos > 0 && (
                            <span>· {item.remainingVideos} left</span>
                          )}
                        </p>
                      </div>
                      <span className="shrink-0 rounded-full border border-rose-200 bg-rose-50 px-2.5 py-0.5 text-[11px] font-semibold text-rose-700">
                        {deadlineLabel(item.daysLeft)}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
              {overdueDeadlines.length > 6 && (
                <p className="mt-2 text-xs font-medium text-rose-800">
                  +{overdueDeadlines.length - 6} more overdue projects
                </p>
              )}
            </div>
          )}

          {dueSoonDeadlines.length > 0 && (
            <div
              className={cn(
                'rounded-2xl border border-amber-200/95 bg-amber-50/65 p-5 shadow-[0_4px_14px_-4px_rgba(217,119,6,0.12),0_1px_3px_rgba(15,23,42,0.05)]',
                attentionCardCount === 1 && 'lg:col-span-2',
              )}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-amber-950">
                  <Clock className="h-4 w-4 text-amber-600" />
                  <h2 className="text-sm font-bold">
                    Due Soon ({dueSoonDeadlines.length})
                  </h2>
                </div>
                <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-semibold text-amber-900">
                  Within 7 days
                </span>
              </div>

              <ul
                className={cn(
                  'mt-3 grid grid-cols-1 gap-2',
                  attentionCardCount === 1 && 'sm:grid-cols-2',
                )}
              >
                {dueSoonDeadlines.slice(0, 6).map(item => (
                  <li key={item.projectId}>
                    <Link
                      href={
                        item.hasSubsetMine
                          ? `/projects/${item.projectId}?mine=1`
                          : `/projects/${item.projectId}`
                      }
                      className="group flex items-center justify-between gap-3 rounded-xl border border-amber-200/80 bg-white px-3.5 py-2.5 shadow-2xs transition-all hover:border-amber-300 hover:shadow-xs"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-semibold text-slate-900 group-hover:text-[color:var(--brand-ink)]">
                          {item.courseName}
                        </p>
                        <p className="mt-0.5 flex items-center gap-1.5 text-xs text-slate-500">
                          <Calendar className="h-3 w-3 shrink-0" />
                          <span>{formatDateShort(item.dueDate)}</span>
                          {item.remainingVideos > 0 && (
                            <span>· {item.remainingVideos} left</span>
                          )}
                        </p>
                      </div>
                      <span className="shrink-0 rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-[11px] font-semibold text-amber-800">
                        {deadlineLabel(item.daysLeft)}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
              {dueSoonDeadlines.length > 6 && (
                <p className="mt-2 text-xs font-medium text-amber-800">
                  +{dueSoonDeadlines.length - 6} more due within 7 days
                </p>
              )}
            </div>
          )}

          {/* Sound Engineer parallel audio queue */}
          {audioQueueItems.length > 0 && (
            <div className="rounded-2xl border border-violet-200/90 bg-violet-50/50 p-5 shadow-2xs">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-violet-950">
                  <Headphones className="h-4 w-4 text-violet-600" />
                  <h2 className="text-sm font-bold">
                    Audio Editing Queue ({audioQueueItems.reduce((s, i) => s + i.pendingAudioCount, 0)} videos)
                  </h2>
                </div>
                <span className="rounded-full bg-violet-100 px-2 py-0.5 text-[11px] font-semibold text-violet-800">
                  Audio pending
                </span>
              </div>
              <ul className="mt-3 space-y-2">
                {audioQueueItems.slice(0, 5).map(item => (
                  <li key={item.projectId}>
                    <Link
                      href={`/projects/${item.projectId}`}
                      className="group flex items-center justify-between gap-3 rounded-xl border border-violet-200/80 bg-white px-3.5 py-2.5 transition-colors hover:border-violet-400"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-semibold text-slate-900 group-hover:text-violet-800">
                          {item.courseName}
                        </p>
                        <p className="mt-0.5 text-xs text-slate-500">
                          {item.pendingAudioCount} of {item.totalVideos} videos waiting on audio
                        </p>
                      </div>
                      <ArrowUpRight className="h-4 w-4 shrink-0 text-slate-400 group-hover:text-violet-700" />
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {/* Missing Info nudge (missing project unit/faculty or videos in Review/Done missing link/duration) */}
          {missingInfoItems.length > 0 && (
            <div className="rounded-2xl border border-orange-200/95 bg-orange-50/60 p-5 shadow-[0_4px_14px_-4px_rgba(234,88,12,0.12),0_1px_3px_rgba(15,23,42,0.05)]">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-orange-950">
                  <AlertTriangle className="h-4 w-4 text-orange-600" />
                  <h2 className="text-sm font-bold">
                    Missing Details ({missingInfoItems.length})
                  </h2>
                </div>
                <span className="rounded-full bg-orange-100 px-2.5 py-0.5 text-[11px] font-semibold text-orange-800">
                  Affects reports
                </span>
              </div>
              <ul className="mt-3 space-y-2">
                {missingInfoItems.slice(0, 5).map(item => (
                  <li key={item.videoId != null ? `vid-${item.videoId}` : `proj-${item.projectId}`}>
                    <Link
                      href={item.missingUnit ? `/projects/${item.projectId}` : `/projects/${item.projectId}?mine=1`}
                      className="group flex items-center justify-between gap-3 rounded-xl border border-orange-200/80 bg-white px-3.5 py-2.5 shadow-2xs transition-all hover:border-orange-400"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-semibold text-slate-900 group-hover:text-orange-800">
                          {item.missingUnit ? item.courseName : item.videoTitle}
                        </p>
                        <p className="mt-0.5 truncate text-xs text-slate-500">
                          {item.missingUnit ? (
                            'Missing Faculty / Study Program or University Unit'
                          ) : (
                            <>
                              {item.courseName} · Missing{' '}
                              {item.missingLink && item.missingDuration
                                ? 'link & duration'
                                : item.missingLink
                                  ? 'video link'
                                  : 'duration'}
                            </>
                          )}
                        </p>
                      </div>
                      <ArrowUpRight className="h-4 w-4 shrink-0 text-slate-400 group-hover:text-orange-700" />
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {/* Instructional Designer review / closeout queue */}
          {idActionItems.length > 0 && (
            <div className="rounded-2xl border border-blue-200/90 bg-blue-50/40 p-5 shadow-2xs">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-blue-950">
                  <ClipboardCheck className="h-4 w-4 text-blue-600" />
                  <h2 className="text-sm font-bold">
                    Courses to Review / Close ({idActionItems.length})
                  </h2>
                </div>
                <span className="rounded-full bg-blue-100 px-2 py-0.5 text-[11px] font-semibold text-blue-800">
                  ID follow-up
                </span>
              </div>
              <ul className="mt-3 space-y-2">
                {idActionItems.slice(0, 5).map(item => (
                  <li key={item.projectId}>
                    <Link
                      href={`/projects/${item.projectId}`}
                      className="group flex items-center justify-between gap-3 rounded-xl border border-blue-200/80 bg-white px-3.5 py-2.5 transition-colors hover:border-blue-400"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-semibold text-slate-900 group-hover:text-blue-800">
                          {item.courseName}
                        </p>
                        <p className="mt-0.5 text-xs text-slate-500">
                          {item.allDone
                            ? `All ${item.totalVideos} videos approved — ready to send feedback or close`
                            : `${item.reviewCount} ${item.reviewCount === 1 ? 'video' : 'videos'} waiting for lecturer review`}
                        </p>
                      </div>
                      <ArrowUpRight className="h-4 w-4 shrink-0 text-slate-400 group-hover:text-blue-700" />
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </section>
      )}

      {/* Main Tabbed Table Card */}
      <section className="overflow-hidden rounded-2xl border border-slate-300/80 bg-white shadow-sm">
        {/* Tabs + Filters header */}
        <div className="space-y-3 border-b border-slate-200/80 bg-slate-50/75 px-5 py-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1.5">
              {tabs.map(tab => {
                const active = statusTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setStatusTab(tab.id)}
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
                        'inline-flex h-[18px] min-w-[18px] items-center justify-center rounded-full px-1.5 text-[10px] font-bold tabular-nums leading-none',
                        active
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

            <span className="text-xs font-medium text-slate-500">
              Showing {filteredProjects.length} of {baseList.length}
            </span>
          </div>

          {/* Search + Category + Role + Sort */}
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-12">
            <div className="relative lg:col-span-5">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={query}
                onChange={e => setQuery(e.target.value)}
                placeholder="Search project, lecturer, faculty, or unit…"
                className={cn(FIELD_INPUT_CLASS, 'h-9 bg-white py-1.5 pl-9 pr-8 text-sm')}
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

            <div className="lg:col-span-3">
              <Select value={categoryFilter} onValueChange={setCategoryFilter}>
                <SelectTrigger aria-label="Filter by category" className="h-9 bg-white text-xs font-medium">
                  <SelectValue placeholder="All categories" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All categories</SelectItem>
                  {CATEGORY_FILTER_OPTIONS.map(opt => (
                    <SelectItem key={opt.value} value={opt.value}>
                      {opt.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="lg:col-span-2">
              <Select value={roleFilter} onValueChange={setRoleFilter}>
                <SelectTrigger aria-label="Filter by project role" className="h-9 bg-white text-xs font-medium">
                  <SelectValue placeholder="All roles" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All roles</SelectItem>
                  {availableRoles.map(role => (
                    <SelectItem key={role} value={role}>
                      {role}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="lg:col-span-2">
              <Select value={sortMode} onValueChange={v => setSortMode(v as SortMode)}>
                <SelectTrigger aria-label="Sort projects" className="h-9 bg-white text-xs font-medium">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent align="end">
                  <SelectItem value="due_asc">Due soonest</SelectItem>
                  <SelectItem value="requested_desc">Newest requested</SelectItem>
                  <SelectItem value="alpha">Title (A–Z)</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
        </div>

        {/* Table body */}
        <div className="p-4 sm:p-5">
          {filteredProjects.length === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-xl border-2 border-dashed border-slate-200 bg-slate-50/70 px-6 py-12 text-center">
              {statusTab === 'ongoing' && baseList.length === 0 ? (
                <>
                  <CheckCircle2 className="h-7 w-7 text-emerald-500" />
                  <p className="mt-2 text-sm font-semibold text-slate-800">
                    All caught up — no ongoing projects
                  </p>
                  <p className="mt-1 text-xs text-slate-500">
                    {viewingOther
                      ? `${targetName} currently has no ongoing projects assigned.`
                      : 'You currently have no ongoing projects assigned.'}
                  </p>
                </>
              ) : (
                <>
                  <FolderKanban className="h-7 w-7 text-slate-300" />
                  <p className="mt-2 text-sm font-semibold text-slate-700">
                    No projects match your filters
                  </p>
                  <p className="mt-1 text-xs text-slate-500">
                    Try clearing the search or switching tabs.
                  </p>
                </>
              )}
            </div>
          ) : (
            <DataTable columns={columns} data={filteredProjects} />
          )}
        </div>
      </section>
    </div>
  );
}
