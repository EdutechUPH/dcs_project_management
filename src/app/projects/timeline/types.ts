// src/app/projects/timeline/types.ts

export type TimelineStageKey =
  | 'requested'
  | 'taping'
  | 'editing'
  | 'designing'
  | 'review'
  | 'revision'
  | 'done'
  | 'overdue';

export interface TimelineSegment {
  stage: TimelineStageKey;
  /** YYYY-MM-DD (inclusive start) */
  start: string;
  /** YYYY-MM-DD (inclusive/visual end, always >= start) */
  end: string;
  /** True when reconstructed from legacy timestamps before item_status_history existed. */
  approximate?: boolean;
}

export interface TimelineItem {
  id: number;
  kind: 'video' | 'deliverable';
  title: string;
  ownerName: string | null;
  status: string;
  /** Effective due date (item's own due_date ?? project's due_date), YYYY-MM-DD */
  dueDate: string | null;
  /** Whether the item has its own explicit due_date override */
  hasOwnDueDate: boolean;
  /** YYYY-MM-DD when Sound Engineer marked audio done (videos only) */
  audioDoneAt: string | null;
  segments: TimelineSegment[];
  hasExactHistory: boolean;
  isOverdue: boolean;
}

export type TimelineStatusBucket =
  | 'overdue'
  | 'active'
  | 'completed'
  | 'pending'
  | 'cancelled';

export interface TimelineProject {
  id: number;
  name: string;
  category: string;
  unit: string | null;
  leadName: string;
  leadInitials: string;
  statusBucket: TimelineStatusBucket;
  rawStatus: string;
  /** 0..100 */
  progress: number;
  doneCount: number;
  totalCount: number;
  /** Days late relative to today (only > 0 when statusBucket === 'overdue') */
  overdueDays: number;
  /** Days finished ahead of due date (only > 0 when completed early) */
  earlyDays: number;
  /** YYYY-MM-DD project start (created_at) */
  startDate: string;
  /** YYYY-MM-DD effective project due date (may be null for genuinely undated projects) */
  dueDate: string | null;
  /** YYYY-MM-DD visual right edge of project bar */
  endDate: string;
  /** Earliest recorded old_due_date from due_date_changes if different from dueDate */
  originalDueDate: string | null;
  rescheduleCount: number;
  itemKind: 'video' | 'deliverable' | 'mixed';
  outOfYearTerm: { term: string; direction: 'behind' | 'ahead' } | null;
  /** True when every video/deliverable is Done on an Ongoing project (awaiting closeout/feedback). */
  allItemsDone: boolean;
  /** True when active project is waiting solely on lecturer review. */
  waitingLecturer: boolean;
  items: TimelineItem[];
}

export interface StageMeta {
  label: string;
  short: string;
  bg: string;
  border: string;
  ink: string;
  dot: string;
  pillClass: string;
  desc: string;
}

/** Calm, low-saturation Nordic/clinical palette with crisp dark tonal ink. */
export const STAGE_META: Record<TimelineStageKey, StageMeta> = {
  requested: {
    label: 'Requested',
    short: 'Req',
    bg: '#f1f5f9',
    border: '#cbd5e1',
    ink: '#475569',
    dot: '#94a3b8',
    pillClass: 'bg-slate-100 text-slate-700 border-slate-300',
    desc: 'Logged in queue awaiting studio scheduling or source materials.',
  },
  taping: {
    label: 'Scheduled for Taping',
    short: 'Taping',
    bg: '#eef2ff',
    border: '#c7d2fe',
    ink: '#3730a3',
    dot: '#818cf8',
    pillClass: 'bg-indigo-50 text-indigo-800 border-indigo-200',
    desc: 'Studio recording booked or footage being captured.',
  },
  editing: {
    label: 'Video Editing',
    short: 'Edit',
    bg: '#dbeafe',
    border: '#93c5fd',
    ink: '#1e40af',
    dot: '#60a5fa',
    pillClass: 'bg-sky-50 text-sky-900 border-sky-200',
    desc: 'Active video assembly, graphics, colour, and audio syncing.',
  },
  designing: {
    label: 'Design Work',
    short: 'Design',
    bg: '#f3e8ff',
    border: '#d8b4fe',
    ink: '#6b21a8',
    dot: '#c084fc',
    pillClass: 'bg-purple-50 text-purple-800 border-purple-200',
    desc: 'Active graphic design, layout production, or visual asset creation.',
  },
  review: {
    label: 'Client Review',
    short: 'Review',
    bg: '#fef3c7',
    border: '#fcd34d',
    ink: '#92400e',
    dot: '#fbbf24',
    pillClass: 'bg-amber-50 text-amber-900 border-amber-200',
    desc: 'Draft delivered — waiting for lecturer or unit sign-off.',
  },
  revision: {
    label: 'Revision Loop',
    short: 'Rev',
    bg: '#ffedd5',
    border: '#fdba74',
    ink: '#9a3412',
    dot: '#fb923c',
    pillClass: 'bg-orange-50 text-orange-900 border-orange-200',
    desc: 'Changes requested in feedback; team is revising before re-sending.',
  },
  done: {
    label: 'Approved / Done',
    short: 'Done',
    bg: '#d1fae5',
    border: '#6ee7b7',
    ink: '#065f46',
    dot: '#34d399',
    pillClass: 'bg-emerald-50 text-emerald-800 border-emerald-200',
    desc: 'Final deliverable approved and marked complete.',
  },
  overdue: {
    label: 'Past Due Overrun',
    short: 'Late',
    bg: '#fff1f2',
    border: '#fda4af',
    ink: '#9f1239',
    dot: '#fb7185',
    pillClass: 'bg-rose-50 text-rose-800 border-rose-200',
    desc: 'Effective deadline has passed and this item is still unfinished.',
  },
};

export const CATEGORY_DOT: Record<string, string> = {
  'Course Video': '#3b82f6',
  'Video Chapel': '#6366f1',
  'Podcast': '#a855f7',
  'Workshop': '#0ea5e9',
  'Event Documentation': '#14b8a6',
  'Graphic Design': '#8b5cf6',
  'Social Media': '#06b6d4',
  'Other DCS Projects': '#64748b',
};
