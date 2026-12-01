// src/app/projects/timeline/segments.ts
//
// Honest, deterministic stage-segment reconstruction for the Projects Timeline.
// Uses exact `item_status_history` transitions when present, and falls back
// gracefully to real existing timestamps (`created_at`, `delivered_at`,
// `video_feedback_log` / `deliverable_feedback_log`, `completed_at`, `due_date`)
// without ever fabricating fake transition dates for legacy rows (AI_README §11).

import type { TimelineSegment, TimelineStageKey } from './types';

export interface HistoryRow {
  from_status: string | null;
  to_status: string;
  changed_at: string;
}

export interface FeedbackEventRow {
  status_context: string | null;
  created_at: string;
}

export interface BuildSegmentsInput {
  kind: 'video' | 'deliverable';
  status: string;
  createdAt: string | null | undefined;
  deliveredAt: string | null | undefined;
  completedAt: string | null | undefined;
  effectiveDueDate: string | null | undefined;
  projectStart: string;
  projectEnd: string;
  todayStr: string;
  history: HistoryRow[];
  feedbackEvents: FeedbackEventRow[];
}

const DAY_MS = 86_400_000;

/** Extracts `YYYY-MM-DD` from any ISO string or Date in UTC/local safe manner. */
export function toIsoDay(value: string | Date | null | undefined): string | null {
  if (!value) return null;
  if (typeof value === 'string') {
    const match = /^(\d{4}-\d{2}-\d{2})/.exec(value.trim());
    if (match) return match[1];
  }
  const d = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(d.getTime())) return null;
  return d.toISOString().slice(0, 10);
}

export function parseUtcDay(iso: string): Date {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(Date.UTC(y, (m || 1) - 1, d || 1));
}

export function diffDays(startIso: string, endIso: string): number {
  return Math.round((parseUtcDay(endIso).getTime() - parseUtcDay(startIso).getTime()) / DAY_MS);
}

export function addDaysIso(iso: string, days: number): string {
  const dt = new Date(parseUtcDay(iso).getTime() + days * DAY_MS);
  return dt.toISOString().slice(0, 10);
}

export function minIso(a: string, b: string): string {
  return a <= b ? a : b;
}

export function maxIso(a: string, b: string): string {
  return a >= b ? a : b;
}

export function mapStatusToStage(
  status: string,
  kind: 'video' | 'deliverable',
): TimelineStageKey {
  const normalized = status.trim().toLowerCase();
  if (normalized === 'done' || normalized === 'approved' || normalized === 'completed') {
    return 'done';
  }
  if (normalized === 'review' || normalized === 'ready for review') {
    return 'review';
  }
  if (normalized.includes('revision')) {
    return 'revision';
  }
  if (normalized.includes('taping') || normalized.includes('record')) {
    return 'taping';
  }
  if (normalized === 'requested' || normalized === 'pending') {
    return 'requested';
  }
  if (kind === 'deliverable') {
    return 'designing';
  }
  return 'editing';
}

function mergeSegments(raw: TimelineSegment[]): TimelineSegment[] {
  const cleaned: TimelineSegment[] = [];
  for (const seg of raw) {
    if (!seg.start || !seg.end) continue;
    const end = seg.end < seg.start ? seg.start : seg.end;
    const prev = cleaned[cleaned.length - 1];
    if (prev && prev.stage === seg.stage && prev.end >= seg.start) {
      prev.end = maxIso(prev.end, end);
      prev.approximate = prev.approximate && seg.approximate;
    } else {
      cleaned.push({ ...seg, end });
    }
  }
  // Guarantee a minimum 1-day visual span on the overall bar when start === end
  if (cleaned.length === 1 && cleaned[0].start === cleaned[0].end) {
    cleaned[0].end = addDaysIso(cleaned[0].start, 1);
  }
  return cleaned;
}

function appendOverdueIfApplicable(
  segments: TimelineSegment[],
  status: string,
  effectiveDueDate: string | null,
  todayStr: string,
): { segments: TimelineSegment[]; isOverdue: boolean } {
  const isTeamOwed = status !== 'Done' && status !== 'Review';
  if (!isTeamOwed || !effectiveDueDate || effectiveDueDate >= todayStr) {
    return { segments, isOverdue: false };
  }

  // Clamp last active segment at due date if it crossed past due, then show hatched overrun
  const next = segments.map(s => ({ ...s }));
  const last = next[next.length - 1];
  if (last && last.stage !== 'done' && last.stage !== 'overdue') {
    if (last.start < effectiveDueDate && last.end > effectiveDueDate) {
      last.end = effectiveDueDate;
    } else if (last.start >= effectiveDueDate) {
      // Item wasn't even started until after due date — keep small body then overdue
      last.end = maxIso(last.start, todayStr);
      return {
        segments: mergeSegments(
          next.map((s, idx) => (idx === next.length - 1 ? { ...s, stage: 'overdue' as const } : s)),
        ),
        isOverdue: true,
      };
    }
  }

  const overrunStart = last ? maxIso(last.end, effectiveDueDate) : effectiveDueDate;
  next.push({
    stage: 'overdue',
    start: overrunStart,
    end: maxIso(overrunStart, todayStr),
  });

  return { segments: mergeSegments(next), isOverdue: true };
}

/**
 * Reconstructs ordered multi-stage segments for one video or deliverable.
 */
export function buildItemSegments(input: BuildSegmentsInput): {
  segments: TimelineSegment[];
  hasExactHistory: boolean;
  isOverdue: boolean;
} {
  const {
    kind,
    status,
    createdAt,
    deliveredAt,
    completedAt,
    effectiveDueDate,
    projectStart,
    projectEnd,
    todayStr,
    history,
    feedbackEvents,
  } = input;

  const startDay = toIsoDay(createdAt) ?? projectStart;
  const deliveredDay = toIsoDay(deliveredAt);
  const completedDay = toIsoDay(completedAt);
  const dueDay = toIsoDay(effectiveDueDate);

  // ---------------------------------------------------------------------------
  // PATH A: Exact transition log from `item_status_history`
  // ---------------------------------------------------------------------------
  if (history.length > 0) {
    const sorted = [...history].sort((a, b) => a.changed_at.localeCompare(b.changed_at));
    const revDates = feedbackEvents
      .filter(f => (f.status_context ?? '').toLowerCase().includes('revision'))
      .map(f => toIsoDay(f.created_at))
      .filter((d): d is string => Boolean(d))
      .sort();

    // Build chronological transitions: { day, stage }
    const points: { day: string; stage: TimelineStageKey }[] = [];
    const firstDay = toIsoDay(sorted[0].changed_at) ?? startDay;
    if (startDay < firstDay) {
      const initialStage = sorted[0].from_status
        ? mapStatusToStage(sorted[0].from_status, kind)
        : mapStatusToStage(sorted[0].to_status, kind);
      points.push({ day: startDay, stage: initialStage });
    }

    for (const h of sorted) {
      const d = toIsoDay(h.changed_at);
      if (!d) continue;
      let stage = mapStatusToStage(h.to_status, kind);
      // If returning from Review back to Editing/In Progress, mark as Revision Loop
      const fromNorm = (h.from_status ?? '').toLowerCase();
      if (fromNorm === 'review' && (stage === 'editing' || stage === 'designing')) {
        stage = 'revision';
      }
      points.push({ day: d, stage });
    }

    // Splice any revision feedback timestamps that fell inside a Review stretch
    for (const revD of revDates) {
      points.push({ day: revD, stage: 'revision' });
    }
    points.sort((a, b) => a.day.localeCompare(b.day));

    const finalEnd =
      status === 'Done'
        ? maxIso(completedDay ?? points[points.length - 1]?.day ?? todayStr, addDaysIso(points[points.length - 1]?.day ?? startDay, 1))
        : maxIso(todayStr, points[points.length - 1]?.day ?? startDay);

    const segs: TimelineSegment[] = [];
    for (let i = 0; i < points.length; i++) {
      const curr = points[i];
      const nextDay = i + 1 < points.length ? points[i + 1].day : finalEnd;
      if (nextDay > curr.day || i === points.length - 1) {
        segs.push({
          stage: curr.stage,
          start: curr.day,
          end: maxIso(curr.day, nextDay),
        });
      }
    }

    const merged = mergeSegments(segs);
    const { segments, isOverdue } = appendOverdueIfApplicable(merged, status, dueDay, todayStr);
    return { segments, hasExactHistory: true, isOverdue };
  }

  // ---------------------------------------------------------------------------
  // PATH B: Legacy reconstruction from real timestamps only (honest fallback)
  // ---------------------------------------------------------------------------
  const workStage: TimelineStageKey = kind === 'deliverable' ? 'designing' : 'editing';
  const currentStage = mapStatusToStage(status, kind);

  const sortedFeedback = [...feedbackEvents]
    .map(f => ({
      day: toIsoDay(f.created_at),
      ctx: (f.status_context ?? '').toLowerCase(),
    }))
    .filter((f): f is { day: string; ctx: string } => Boolean(f.day))
    .sort((a, b) => a.day.localeCompare(b.day));

  const segs: TimelineSegment[] = [];

  if (deliveredDay && deliveredDay >= startDay) {
    // 1. Pre-delivery production stretch (approximate because we don't know exact Taping vs Editing split)
    if (deliveredDay > startDay) {
      segs.push({
        stage: workStage,
        start: startDay,
        end: deliveredDay,
        approximate: true,
      });
    }

    // 2. Walk review & revision feedback events from deliveredDay onward
    let cursorDay = deliveredDay;
    let cursorStage: TimelineStageKey = 'review';

    for (const ev of sortedFeedback) {
      if (ev.day < deliveredDay) continue;
      if (ev.ctx.includes('revision')) {
        if (ev.day > cursorDay) {
          segs.push({ stage: cursorStage, start: cursorDay, end: ev.day });
        }
        cursorDay = ev.day;
        cursorStage = 'revision';
      } else if (ev.ctx.includes('ready for review')) {
        if (ev.day > cursorDay) {
          segs.push({ stage: cursorStage, start: cursorDay, end: ev.day });
        }
        cursorDay = ev.day;
        cursorStage = 'review';
      } else if (ev.ctx.includes('approved')) {
        if (ev.day > cursorDay) {
          segs.push({ stage: cursorStage, start: cursorDay, end: ev.day });
        }
        cursorDay = ev.day;
        cursorStage = 'done';
      }
    }

    // 3. Close out up to completedDay or today
    if (status === 'Done') {
      const doneStart = completedDay ? maxIso(cursorDay, completedDay) : cursorDay;
      if (doneStart > cursorDay && cursorStage !== 'done') {
        segs.push({ stage: cursorStage, start: cursorDay, end: doneStart });
      }
      const doneEnd = addDaysIso(doneStart, 2);
      segs.push({ stage: 'done', start: doneStart, end: doneEnd });
    } else {
      const endTarget = maxIso(cursorDay, todayStr);
      // If item was sent back to editing/revision and currently not in Review
      const tailStage =
        status === 'Review'
          ? 'review'
          : cursorStage === 'revision'
            ? 'revision'
            : currentStage;
      segs.push({ stage: tailStage, start: cursorDay, end: maxIso(endTarget, addDaysIso(cursorDay, 1)) });
    }
  } else {
    // No delivered_at recorded yet
    if (status === 'Done') {
      const doneEnd = completedDay
        ? maxIso(startDay, completedDay)
        : maxIso(startDay, minIso(projectEnd, dueDay ?? todayStr));
      if (completedDay && completedDay > startDay) {
        // Show production stretch + done cap
        const prodEnd = addDaysIso(completedDay, -2) > startDay ? addDaysIso(completedDay, -2) : startDay;
        if (prodEnd > startDay) {
          segs.push({ stage: workStage, start: startDay, end: prodEnd, approximate: true });
        }
        segs.push({ stage: 'done', start: prodEnd, end: maxIso(completedDay, addDaysIso(prodEnd, 1)), approximate: true });
      } else {
        segs.push({
          stage: 'done',
          start: startDay,
          end: maxIso(doneEnd, addDaysIso(startDay, 1)),
          approximate: true,
        });
      }
    } else {
      // Active item still before review — honestly render in its current status up to today (or due date)
      const activeEnd = maxIso(startDay, todayStr);
      segs.push({
        stage: currentStage,
        start: startDay,
        end: maxIso(activeEnd, addDaysIso(startDay, 1)),
        approximate: true,
      });
    }
  }

  const merged = mergeSegments(segs);
  const { segments, isOverdue } = appendOverdueIfApplicable(merged, status, dueDay, todayStr);
  return { segments, hasExactHistory: false, isOverdue };
}
