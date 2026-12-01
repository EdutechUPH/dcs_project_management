// src/app/projects/timeline/loadTimelineProjects.ts
//
// Server-side loader invoked ONLY when the user switches the Projects page to
// `?view=timeline`. Zero extra queries run on the default Table view.

import type { SupabaseClient } from '@supabase/supabase-js';
import { deadlineFor, projectDeadlineState } from '@/lib/dates';
import { normalizeCategory } from '@/lib/project-categories';
import { outOfYearTerm, type YearScope } from '@/lib/academic-year';
import {
  buildItemSegments,
  diffDays,
  maxIso,
  toIsoDay,
  type FeedbackEventRow,
  type HistoryRow,
} from './segments';
import type { TimelineItem, TimelineProject, TimelineStatusBucket } from './types';

interface RawTimelineVideo {
  id: number;
  project_id: number;
  title: string | null;
  status: string;
  created_at: string | null;
  due_date: string | null;
  audio_done_at: string | null;
  delivered_at: string | null;
  completed_at: string | null;
  position: number | null;
  main_editor_id: string | null;
  profiles: { full_name: string | null } | { full_name: string | null }[] | null;
}

interface RawTimelineDeliverable {
  id: number;
  project_id: number;
  title: string | null;
  deliverable_type: string | null;
  status: string;
  created_at: string | null;
  due_date: string | null;
  delivered_at?: string | null;
  completed_at?: string | null;
  position: number | null;
  assignee_id: string | null;
}

interface RawAssignment {
  role: string;
  profile_id?: string | null;
  profiles: { full_name: string | null } | { full_name: string | null }[] | null;
}

interface RawTimelineProject {
  id: number;
  course_name: string | null;
  created_at: string | null;
  due_date: string | null;
  status: string | null;
  project_category: string | null;
  requester_name: string | null;
  term_id: number | null;
  faculties: { name: string } | { name: string }[] | null;
  prodi: { name: string } | { name: string }[] | null;
  videos: RawTimelineVideo[] | null;
  project_assignments: RawAssignment[] | null;
  feedback_submission: { submitted_at: string | null } | { submitted_at: string | null }[] | null;
}

interface DueDateChangeRow {
  project_id: number;
  old_due_date: string | null;
  new_due_date: string | null;
  changed_at: string;
}

interface ItemHistoryDbRow {
  item_type: 'video' | 'deliverable';
  item_id: number;
  from_status: string | null;
  to_status: string;
  changed_at: string;
}

const LEAD_ROLE_PRIORITY = [
  'Main Editor / Videographer',
  'Graphic Designer',
  'Instructional Designer',
  'Documenter / Photographer',
  'Presenter / Trainer',
];

function unwrapSingle<T>(val: T | T[] | null | undefined): T | null {
  if (!val) return null;
  return Array.isArray(val) ? (val[0] ?? null) : val;
}

function initialsFrom(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '—';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

function pickLeadName(assignments: RawAssignment[] | null | undefined): string {
  const list = assignments ?? [];
  for (const role of LEAD_ROLE_PRIORITY) {
    const match = list.find(a => a.role === role);
    const full = unwrapSingle(match?.profiles)?.full_name?.trim();
    if (full) return full;
  }
  for (const a of list) {
    const full = unwrapSingle(a.profiles)?.full_name?.trim();
    if (full) return full;
  }
  return 'Unassigned';
}

export interface LoadTimelineArgs {
  validProjectIds: number[];
  searchQuery?: string;
  facultyIds: string[] | null;
  termIds: string[] | null;
  scopingToYear: boolean;
  yearScope: YearScope;
  profileNamesById: Map<string, string>;
}

export async function loadTimelineProjects(
  supabase: SupabaseClient,
  args: LoadTimelineArgs,
): Promise<{ projects: TimelineProject[]; hasExactHistoryTable: boolean; todayStr: string }> {
  const todayStr = new Date().toISOString().slice(0, 10);

  if (args.validProjectIds.length === 0) {
    return { projects: [], hasExactHistoryTable: false, todayStr };
  }

  let projectQuery = supabase
    .from('projects')
    .select(
      'id, course_name, created_at, due_date, status, project_category, requester_name, term_id, faculties(name), prodi(name), videos(id, project_id, title, status, created_at, due_date, audio_done_at, delivered_at, completed_at, position, main_editor_id, profiles(full_name)), project_assignments(role, profile_id, profiles(full_name)), feedback_submission(submitted_at)',
    )
    .in('id', args.validProjectIds)
    .order('due_date', { ascending: true })
    .limit(120);

  if (args.searchQuery) {
    projectQuery = projectQuery.ilike('course_name', `%${args.searchQuery}%`);
  }
  if (args.facultyIds) {
    projectQuery = projectQuery.in('faculty_id', args.facultyIds);
  }
  if (args.termIds) {
    projectQuery = projectQuery.in('term_id', args.termIds);
  }

  const { data: rawProjects, error: projErr } = await projectQuery;
  if (projErr || !rawProjects || rawProjects.length === 0) {
    return { projects: [], hasExactHistoryTable: false, todayStr };
  }

  const typedProjects = rawProjects as unknown as RawTimelineProject[];
  const projectIds = typedProjects.map(p => p.id);
  const allVideoIds: number[] = [];
  for (const p of typedProjects) {
    for (const v of p.videos ?? []) {
      allVideoIds.push(v.id);
    }
  }

  // Parallel supporting reads — optional tables gracefully degrade if migration not yet run
  const [delivRes, shiftsRes, videoFbRes, historyRes] = await Promise.all([
    supabase
      .from('project_deliverables')
      .select('id, project_id, title, deliverable_type, status, created_at, due_date, delivered_at, completed_at, position, assignee_id')
      .in('project_id', projectIds)
      .order('position', { ascending: true })
      .order('id', { ascending: true }),
    supabase
      .from('due_date_changes')
      .select('project_id, old_due_date, new_due_date, changed_at')
      .in('project_id', projectIds)
      .is('video_id', null)
      .order('changed_at', { ascending: true }),
    allVideoIds.length > 0
      ? supabase
          .from('video_feedback_log')
          .select('video_id, status_context, created_at')
          .in('video_id', allVideoIds)
          .order('created_at', { ascending: true })
      : Promise.resolve({ data: [], error: null }),
    supabase
      .from('item_status_history')
      .select('item_type, item_id, from_status, to_status, changed_at')
      .in('project_id', projectIds)
      .order('changed_at', { ascending: true }),
  ]);

  const deliverables: RawTimelineDeliverable[] =
    !delivRes.error && delivRes.data ? (delivRes.data as unknown as RawTimelineDeliverable[]) : [];

  const deliverableIds = deliverables.map(d => d.id);
  const delivFbRes =
    deliverableIds.length > 0
      ? await supabase
          .from('deliverable_feedback_log')
          .select('deliverable_id, status_context, created_at')
          .in('deliverable_id', deliverableIds)
          .order('created_at', { ascending: true })
      : { data: [], error: null };

  // Index supporting data
  const deliverablesByProject = new Map<number, RawTimelineDeliverable[]>();
  for (const d of deliverables) {
    const arr = deliverablesByProject.get(d.project_id) ?? [];
    arr.push(d);
    deliverablesByProject.set(d.project_id, arr);
  }

  const shiftsByProject = new Map<number, DueDateChangeRow[]>();
  if (!shiftsRes.error && shiftsRes.data) {
    for (const row of shiftsRes.data as DueDateChangeRow[]) {
      const arr = shiftsByProject.get(row.project_id) ?? [];
      arr.push(row);
      shiftsByProject.set(row.project_id, arr);
    }
  }

  const videoFeedbackById = new Map<number, FeedbackEventRow[]>();
  if (!videoFbRes.error && videoFbRes.data) {
    for (const row of videoFbRes.data as { video_id: number; status_context: string | null; created_at: string }[]) {
      const arr = videoFeedbackById.get(row.video_id) ?? [];
      arr.push({ status_context: row.status_context, created_at: row.created_at });
      videoFeedbackById.set(row.video_id, arr);
    }
  }

  const delivFeedbackById = new Map<number, FeedbackEventRow[]>();
  if (!delivFbRes.error && delivFbRes.data) {
    for (const row of delivFbRes.data as { deliverable_id: number; status_context: string | null; created_at: string }[]) {
      const arr = delivFeedbackById.get(row.deliverable_id) ?? [];
      arr.push({ status_context: row.status_context, created_at: row.created_at });
      delivFeedbackById.set(row.deliverable_id, arr);
    }
  }

  const hasExactHistoryTable = !historyRes.error;
  const historyByKey = new Map<string, HistoryRow[]>();
  if (!historyRes.error && historyRes.data) {
    for (const row of historyRes.data as ItemHistoryDbRow[]) {
      const key = `${row.item_type}:${row.item_id}`;
      const arr = historyByKey.get(key) ?? [];
      arr.push({ from_status: row.from_status, to_status: row.to_status, changed_at: row.changed_at });
      historyByKey.set(key, arr);
    }
  }

  const results: TimelineProject[] = typedProjects.map(p => {
    const videos = [...(p.videos ?? [])].sort(
      (a, b) => (a.position ?? 9999) - (b.position ?? 9999) || a.id - b.id,
    );
    const delivs = deliverablesByProject.get(p.id) ?? [];

    const fb = unwrapSingle(p.feedback_submission);
    const completedFlag = p.status === 'Done' || Boolean(fb?.submitted_at);
    const rawStatus = completedFlag ? 'Done' : (p.status || 'Active');

    const dlState = projectDeadlineState({
      status: rawStatus,
      due_date: p.due_date,
      videos: videos.map(v => ({
        id: v.id,
        title: v.title,
        status: v.status,
        due_date: v.due_date,
        main_editor_id: v.main_editor_id,
      })),
      project_deliverables: delivs.map(d => ({
        id: d.id,
        title: d.title,
        status: d.status,
        due_date: d.due_date,
        assignee_id: d.assignee_id,
      })),
    });

    let statusBucket: TimelineStatusBucket;
    if (completedFlag) {
      statusBucket = 'completed';
    } else if (rawStatus === 'Pending') {
      statusBucket = 'pending';
    } else if (rawStatus === 'Cancelled') {
      statusBucket = 'cancelled';
    } else if (dlState.kind === 'team_overdue') {
      statusBucket = 'overdue';
    } else {
      statusBucket = 'active';
    }

    const totalCount = videos.length + delivs.length;
    const doneCount =
      videos.filter(v => v.status === 'Done').length +
      delivs.filter(d => d.status === 'Done').length;
    const progress =
      totalCount > 0
        ? Math.round((doneCount / totalCount) * 100)
        : statusBucket === 'completed'
          ? 100
          : 0;

    const startDate = toIsoDay(p.created_at) ?? toIsoDay(p.due_date) ?? todayStr;
    const dueDate = toIsoDay(dlState.effectiveDueDate ?? p.due_date);

    // Determine actual completion end date for completed projects
    const completionCandidates = [
      toIsoDay(fb?.submitted_at),
      ...videos.map(v => toIsoDay(v.completed_at)),
      ...delivs.map(d => toIsoDay(d.completed_at)),
    ].filter((d): d is string => Boolean(d));
    const latestDoneDate =
      completionCandidates.length > 0
        ? completionCandidates.reduce((a, b) => (a > b ? a : b))
        : null;

    let endDate: string;
    if (statusBucket === 'completed') {
      endDate = maxIso(startDate, latestDoneDate ?? dueDate ?? todayStr);
    } else if (statusBucket === 'overdue') {
      endDate = maxIso(startDate, todayStr);
    } else {
      endDate = maxIso(startDate, dueDate ?? todayStr);
    }

    const earlyDays =
      statusBucket === 'completed' && dueDate && endDate < dueDate
        ? diffDays(endDate, dueDate)
        : 0;

    const overdueDays =
      statusBucket === 'overdue'
        ? Math.max(1, dlState.daysLate || (dueDate ? diffDays(dueDate, todayStr) : 0))
        : 0;

    // Deadline shift history from due_date_changes
    const shifts = shiftsByProject.get(p.id) ?? [];
    const earliestOldDue = shifts.map(s => toIsoDay(s.old_due_date)).find(Boolean) ?? null;
    const originalDueDate = earliestOldDue && dueDate && earliestOldDue !== dueDate ? earliestOldDue : null;

    // Build child TimelineItems (videos + deliverables)
    const items: TimelineItem[] = [];

    for (const v of videos) {
      const effDue = deadlineFor(v, p);
      const built = buildItemSegments({
        kind: 'video',
        status: v.status,
        createdAt: v.created_at,
        deliveredAt: v.delivered_at,
        completedAt: v.completed_at,
        effectiveDueDate: effDue,
        projectStart: startDate,
        projectEnd: endDate,
        todayStr,
        history: historyByKey.get(`video:${v.id}`) ?? [],
        feedbackEvents: videoFeedbackById.get(v.id) ?? [],
      });

      const ownerName =
        unwrapSingle(v.profiles)?.full_name?.trim() ||
        (v.main_editor_id ? args.profileNamesById.get(v.main_editor_id) ?? null : null);

      items.push({
        id: v.id,
        kind: 'video',
        title: v.title?.trim() || `Video #${v.id}`,
        ownerName,
        status: v.status,
        dueDate: toIsoDay(effDue),
        hasOwnDueDate: Boolean(v.due_date),
        audioDoneAt: toIsoDay(v.audio_done_at),
        segments: built.segments,
        hasExactHistory: built.hasExactHistory,
        isOverdue: built.isOverdue,
      });
    }

    for (const d of delivs) {
      const effDue = deadlineFor(d, p);
      const built = buildItemSegments({
        kind: 'deliverable',
        status: d.status,
        createdAt: d.created_at,
        deliveredAt: d.delivered_at,
        completedAt: d.completed_at,
        effectiveDueDate: effDue,
        projectStart: startDate,
        projectEnd: endDate,
        todayStr,
        history: historyByKey.get(`deliverable:${d.id}`) ?? [],
        feedbackEvents: delivFeedbackById.get(d.id) ?? [],
      });

      const ownerName = d.assignee_id ? args.profileNamesById.get(d.assignee_id) ?? null : null;

      items.push({
        id: d.id,
        kind: 'deliverable',
        title: d.title?.trim() || d.deliverable_type || `Deliverable #${d.id}`,
        ownerName,
        status: d.status,
        dueDate: toIsoDay(effDue),
        hasOwnDueDate: Boolean(d.due_date),
        audioDoneAt: null,
        segments: built.segments,
        hasExactHistory: built.hasExactHistory,
        isOverdue: built.isOverdue,
      });
    }

    const itemKind: 'video' | 'deliverable' | 'mixed' =
      videos.length > 0 && delivs.length > 0
        ? 'mixed'
        : delivs.length > 0
          ? 'deliverable'
          : 'video';

    const leadName = pickLeadName(p.project_assignments);
    const unit =
      unwrapSingle(p.prodi)?.name ||
      unwrapSingle(p.faculties)?.name ||
      p.requester_name?.trim() ||
      null;

    return {
      id: p.id,
      name: p.course_name?.trim() || `Project #${p.id}`,
      category: normalizeCategory(p.project_category),
      unit,
      leadName,
      leadInitials: initialsFrom(leadName),
      statusBucket,
      rawStatus,
      progress,
      doneCount,
      totalCount,
      overdueDays,
      earlyDays,
      startDate,
      dueDate,
      endDate,
      originalDueDate,
      rescheduleCount: shifts.length,
      itemKind,
      outOfYearTerm: args.scopingToYear ? outOfYearTerm({ term_id: p.term_id }, args.yearScope) : null,
      allItemsDone: dlState.kind === 'all_items_done',
      waitingLecturer: dlState.kind === 'waiting_lecturer',
      items,
    };
  });

  return { projects: results, hasExactHistoryTable, todayStr };
}
