// src/lib/dates.ts
//
// One implementation of every date rule the app depends on. These were previously
// re-derived per file — the projects table had its own `formatDate`/`daysBetween`,
// the dashboard and workload pages each did raw `new Date()` arithmetic inline, and
// the deadline rule from AI_README §11 lived only inside the analytics queries.
//
// The important one is `deadlineFor`. The on-time table, the deadline-risk buckets
// and every "days remaining" badge must resolve a deadline the same way, or two
// cards describing the same video disagree. Import it; never re-inline the
// `?? projects.due_date` fallback.

const MS_PER_DAY = 86_400_000;

/**
 * Parse a value out of Postgres.
 *
 * A DATE column comes back as `YYYY-MM-DD`, which `new Date()` reads as UTC
 * midnight — in any timezone behind UTC that is the *previous* day locally, so a
 * deadline silently shifts a day early. Appending the time forces local midnight.
 * A TIMESTAMPTZ already carries its own offset and is parsed as-is.
 */
export function parseDbDate(value: string | null | undefined): Date | null {
  if (!value) return null;
  const date = value.includes('T') || value.includes(':')
    ? new Date(value)
    : new Date(`${value}T00:00:00`);
  return Number.isNaN(date.getTime()) ? null : date;
}

/** 2026-03-12 → "12 Mar 2026". Returns an em dash for anything unparseable. */
export function formatDate(value: string | Date | null | undefined): string {
  const date = value instanceof Date ? value : parseDbDate(value);
  if (!date) return '—';
  return date.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
}

/** 2026-03-12 → "12 Mar". For dense rows where the year is implied by context. */
export function formatDateShort(value: string | Date | null | undefined): string {
  const date = value instanceof Date ? value : parseDbDate(value);
  if (!date) return '—';
  return date.toLocaleDateString('en-GB', { day: '2-digit', month: 'short' });
}

/** Formats a DB date/timestamp into a `YYYY-MM-DD` string for `<input type="date">`, or `''`. */
export function toDateInput(value: string | Date | null | undefined): string {
  if (!value) return '';
  if (typeof value === 'string') {
    const isoMatch = /^(\d{4}-\d{2}-\d{2})/.exec(value.trim());
    if (isoMatch) return isoMatch[1];
  }
  const date = value instanceof Date ? value : parseDbDate(value);
  if (!date) return '';
  const yy = date.getFullYear();
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const dd = String(date.getDate()).padStart(2, '0');
  return `${yy}-${mm}-${dd}`;
}

/** Whole days from `from` to `to`. Negative when `to` is earlier. */
export function daysBetween(from: Date, to: Date): number {
  return Math.round((to.getTime() - from.getTime()) / MS_PER_DAY);
}

/** Days from today until `value`. Negative means it has passed. Null if undated. */
export function daysUntil(value: string | Date | null | undefined): number | null {
  const date = value instanceof Date ? value : parseDbDate(value);
  if (!date) return null;
  return daysBetween(startOfToday(), startOfDay(date));
}

/** Days elapsed since `value`, floored at 0. Null if undated. */
export function daysSince(value: string | Date | null | undefined): number | null {
  const date = value instanceof Date ? value : parseDbDate(value);
  if (!date) return null;
  return Math.max(0, daysBetween(date, new Date()));
}

function startOfDay(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

function startOfToday(): Date {
  return startOfDay(new Date());
}

// ---------------------------------------------------------------------------
// The deadline rule (AI_README §11)
// ---------------------------------------------------------------------------

type HasDueDate = { due_date?: string | null };

/**
 * The deadline that actually applies to a video.
 *
 * A NULL `videos.due_date` means "inherit the project's" — it does not mean the
 * video is undated. Both being null is the genuinely undated case, which callers
 * must report as *Not Tracked* rather than assuming punctuality.
 */
export function deadlineFor(
  video: HasDueDate | null | undefined,
  project: HasDueDate | null | undefined,
): string | null {
  return video?.due_date ?? project?.due_date ?? null;
}

/** True when the video carries its own deadline rather than the project's. */
export function hasOwnDeadline(video: HasDueDate | null | undefined): boolean {
  return Boolean(video?.due_date);
}

export type DeadlineTone = 'neutral' | 'good' | 'warning' | 'critical';

/**
 * Severity for a "days remaining" figure, matching the Deadline Risk buckets in
 * `/analytics` so the same video never reads as urgent on one page and calm on
 * another. Undated returns 'neutral' — unknown is not the same as safe, and the
 * label beside it must say so (STATUS colour never travels alone, AI_README §12).
 */
export function deadlineTone(daysRemaining: number | null): DeadlineTone {
  if (daysRemaining == null) return 'neutral';
  if (daysRemaining < 0) return 'critical';
  if (daysRemaining <= 7) return 'warning';
  return 'good';
}

/** "3 days late" / "due today" / "in 5 days" / "no deadline". */
export function deadlineLabel(daysRemaining: number | null): string {
  if (daysRemaining == null) return 'No deadline';
  if (daysRemaining < 0) {
    const late = Math.abs(daysRemaining);
    return `${late} ${late === 1 ? 'day' : 'days'} late`;
  }
  if (daysRemaining === 0) return 'Due today';
  if (daysRemaining === 1) return 'Due tomorrow';
  return `In ${daysRemaining} days`;
}

// ---------------------------------------------------------------------------
// Project-level effective deadline & Team-vs-Lecturer separation
// ---------------------------------------------------------------------------

export type DeadlineVideoInput = {
  id?: number | null;
  title?: string | null;
  status: string;
  due_date?: string | null;
  main_editor_id?: string | null;
};

export type DeadlineDeliverableInput = {
  id?: number | null;
  title?: string | null;
  status: string;
  due_date?: string | null;
  assignee_id?: string | null;
};

export type ProjectDeadlineInput = {
  status?: string | null;
  due_date?: string | null;
  videos?: DeadlineVideoInput[] | null;
  project_deliverables?: DeadlineDeliverableInput[] | null;
};

export type ProjectDeadlineKind =
  | 'completed'
  | 'all_items_done'
  | 'waiting_lecturer'
  | 'team_overdue'
  | 'team_upcoming'
  | 'undated';

export type ProjectDeadlineState = {
  kind: ProjectDeadlineKind;
  effectiveDueDate: string | null;
  daysLeft: number | null;
  daysLate: number;
  overdueItemCount: number;
  teamOwedCount: number;
  reviewCount: number;
  totalItemCount: number;
  doneItemCount: number;
  isPerItemDeadline: boolean;
  mostUrgentTitle: string | null;
};

/**
 * Single source of truth for a project's live deadline & lateness state across Dashboard,
 * DataTable, Team Workload, My Projects, Project Detail, and Analytics.
 *
 * Key guarantees:
 *  - Respects per-video / per-deliverable `due_date` overrides (`deadlineFor`).
 *  - Separates **Team-Owed** work (Editing / Taping / Requested / In Progress) from
 *    **Waiting on Lecturer** (`Review`) so delivered work is never flagged as team-overdue.
 *  - Recognizes **All items done** (e.g. 15/15 videos Done awaiting feedback/closeout) so
 *    completed queues stop reading as overdue or active editing load.
 *  - When `forMemberId` is passed and that person owns specific videos/deliverables, scopes
 *    lateness strictly to THEIR items rather than blaming them for another teammate's queue.
 */
export function projectDeadlineState(
  project: ProjectDeadlineInput,
  options?: { forMemberId?: string | null; isCompleted?: boolean },
): ProjectDeadlineState {
  const videos = project.videos ?? [];
  const deliverables = project.project_deliverables ?? [];

  type UnifiedItem = {
    title: string | null;
    status: string;
    due_date: string | null;
    ownerId: string | null;
  };

  const allItems: UnifiedItem[] = [
    ...videos.map(v => ({
      title: v.title ?? null,
      status: v.status,
      due_date: v.due_date ?? null,
      ownerId: v.main_editor_id ?? null,
    })),
    ...deliverables.map(d => ({
      title: d.title ?? null,
      status: d.status,
      due_date: d.due_date ?? null,
      ownerId: d.assignee_id ?? null,
    })),
  ];

  // If evaluating for a specific team member who owns individual items on this project,
  // judge lateness on THEIR items (support roles with no per-item owner fall back to all items).
  const memberItems = options?.forMemberId
    ? allItems.filter(i => i.ownerId === options.forMemberId)
    : [];
  const items = memberItems.length > 0 ? memberItems : allItems;

  const doneCount = items.filter(i => i.status === 'Done').length;
  const reviewItems = items.filter(i => i.status === 'Review');
  const teamOwedItems = items.filter(i => i.status !== 'Done' && i.status !== 'Review');

  if (options?.isCompleted || project.status === 'Done') {
    return {
      kind: 'completed',
      effectiveDueDate: project.due_date ?? null,
      daysLeft: null,
      daysLate: 0,
      overdueItemCount: 0,
      teamOwedCount: 0,
      reviewCount: reviewItems.length,
      totalItemCount: items.length,
      doneItemCount: doneCount,
      isPerItemDeadline: false,
      mostUrgentTitle: null,
    };
  }

  // Project has individual videos / deliverables
  if (items.length > 0) {
    if (teamOwedItems.length === 0 && reviewItems.length === 0) {
      return {
        kind: 'all_items_done',
        effectiveDueDate: project.due_date ?? null,
        daysLeft: null,
        daysLate: 0,
        overdueItemCount: 0,
        teamOwedCount: 0,
        reviewCount: 0,
        totalItemCount: items.length,
        doneItemCount: doneCount,
        isPerItemDeadline: false,
        mostUrgentTitle: null,
      };
    }

    if (teamOwedItems.length === 0 && reviewItems.length > 0) {
      return {
        kind: 'waiting_lecturer',
        effectiveDueDate: project.due_date ?? null,
        daysLeft: null,
        daysLate: 0,
        overdueItemCount: 0,
        teamOwedCount: 0,
        reviewCount: reviewItems.length,
        totalItemCount: items.length,
        doneItemCount: doneCount,
        isPerItemDeadline: false,
        mostUrgentTitle: null,
      };
    }

    let minDays: number | null = null;
    let bestDueDate: string | null = null;
    let bestIsOverride = false;
    let bestTitle: string | null = null;
    let overdueItemCount = 0;

    for (const item of teamOwedItems) {
      const dl = deadlineFor(item, project);
      const d = daysUntil(dl);
      if (d != null && d < 0) overdueItemCount++;
      if (d != null && (minDays == null || d < minDays)) {
        minDays = d;
        bestDueDate = dl;
        bestIsOverride = Boolean(item.due_date);
        bestTitle = item.title;
      }
    }

    if (minDays != null && minDays < 0) {
      return {
        kind: 'team_overdue',
        effectiveDueDate: bestDueDate,
        daysLeft: minDays,
        daysLate: Math.abs(minDays),
        overdueItemCount,
        teamOwedCount: teamOwedItems.length,
        reviewCount: reviewItems.length,
        totalItemCount: items.length,
        doneItemCount: doneCount,
        isPerItemDeadline: bestIsOverride,
        mostUrgentTitle: bestTitle,
      };
    }

    if (minDays != null) {
      return {
        kind: 'team_upcoming',
        effectiveDueDate: bestDueDate,
        daysLeft: minDays,
        daysLate: 0,
        overdueItemCount: 0,
        teamOwedCount: teamOwedItems.length,
        reviewCount: reviewItems.length,
        totalItemCount: items.length,
        doneItemCount: doneCount,
        isPerItemDeadline: bestIsOverride,
        mostUrgentTitle: bestTitle,
      };
    }

    return {
      kind: 'undated',
      effectiveDueDate: null,
      daysLeft: null,
      daysLate: 0,
      overdueItemCount: 0,
      teamOwedCount: teamOwedItems.length,
      reviewCount: reviewItems.length,
      totalItemCount: items.length,
      doneItemCount: doneCount,
      isPerItemDeadline: false,
      mostUrgentTitle: null,
    };
  }

  // Project-level tracking (0 videos & 0 deliverables — e.g. Workshop, Event, Graphic Design)
  const d = daysUntil(project.due_date);
  if (d != null && d < 0) {
    return {
      kind: 'team_overdue',
      effectiveDueDate: project.due_date ?? null,
      daysLeft: d,
      daysLate: Math.abs(d),
      overdueItemCount: 1,
      teamOwedCount: 1,
      reviewCount: 0,
      totalItemCount: 0,
      doneItemCount: 0,
      isPerItemDeadline: false,
      mostUrgentTitle: null,
    };
  }
  if (d != null) {
    return {
      kind: 'team_upcoming',
      effectiveDueDate: project.due_date ?? null,
      daysLeft: d,
      daysLate: 0,
      overdueItemCount: 0,
      teamOwedCount: 1,
      reviewCount: 0,
      totalItemCount: 0,
      doneItemCount: 0,
      isPerItemDeadline: false,
      mostUrgentTitle: null,
    };
  }
  return {
    kind: 'undated',
    effectiveDueDate: null,
    daysLeft: null,
    daysLate: 0,
    overdueItemCount: 0,
    teamOwedCount: 1,
    reviewCount: 0,
    totalItemCount: 0,
    doneItemCount: 0,
    isPerItemDeadline: false,
    mostUrgentTitle: null,
  };
}

// ---------------------------------------------------------------------------
// Runtime
// ---------------------------------------------------------------------------

/** Videos store minutes and seconds separately; this is their total in minutes. */
export function runtimeMinutes(
  video: { duration_minutes?: number | null; duration_seconds?: number | null } | null | undefined,
): number {
  if (!video) return 0;
  return (video.duration_minutes ?? 0) + (video.duration_seconds ?? 0) / 60;
}
