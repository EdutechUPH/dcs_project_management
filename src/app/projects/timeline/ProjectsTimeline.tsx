// src/app/projects/timeline/ProjectsTimeline.tsx
'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  ArrowUpRight,
  CheckCircle2,
  ChevronRight,
  Clock,
  HelpCircle,
  Layers,
  PauseCircle,
  XCircle,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { addDaysIso, diffDays, parseUtcDay } from './segments';
import {
  CATEGORY_DOT,
  STAGE_META,
  type TimelineItem,
  type TimelineProject,
  type TimelineSegment,
  type TimelineStageKey,
} from './types';
import './timeline.css';

type ZoomMode = 'week' | 'month' | 'term';
type GroupByMode = 'urgency' | 'editor' | 'category';

const ZOOM_PX_PER_DAY: Record<ZoomMode, number> = {
  week: 17,
  month: 10.5,
  term: 6.4,
};

const HEADER_H = 60;
const GROUP_H = 34;
const PARENT_H = 62;
const CHILD_H = 42;
const DAY_MS = 86_400_000;

const LEGEND_STAGES: TimelineStageKey[] = [
  'requested',
  'taping',
  'editing',
  'designing',
  'review',
  'revision',
  'done',
  'overdue',
];

function fmtShort(iso: string): string {
  const d = parseUtcDay(iso);
  return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' });
}

function fmtShortWithYear(iso: string): string {
  const d = parseUtcDay(iso);
  return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: '2-digit', timeZone: 'UTC' });
}

function shortPersonName(full: string): string {
  const parts = full.trim().split(/\s+/).filter(Boolean);
  if (parts.length <= 1) return full;
  return `${parts[0]} ${parts[1][0]}.`;
}

function startOfMonday(iso: string): string {
  const d = parseUtcDay(iso);
  const dow = d.getUTCDay(); // 0=Sun, 1=Mon
  const diffToMon = dow === 0 ? -6 : 1 - dow;
  return addDaysIso(iso, diffToMon);
}

type InspectorState =
  | { kind: 'project'; project: TimelineProject }
  | { kind: 'overrun'; project: TimelineProject }
  | { kind: 'shift'; project: TimelineProject }
  | { kind: 'progress'; project: TimelineProject }
  | { kind: 'segment'; project: TimelineProject; item: TimelineItem; segment: TimelineSegment }
  | { kind: 'audio'; project: TimelineProject; item: TimelineItem }
  | { kind: 'itemDue'; project: TimelineProject; item: TimelineItem }
  | { kind: 'stageLegend'; stage: TimelineStageKey }
  | { kind: 'help'; title: string; body: string };

interface ProjectsTimelineProps {
  projects: TimelineProject[];
  todayStr: string;
  hasExactHistoryTable: boolean;
}

export default function ProjectsTimeline({
  projects,
  todayStr,
  hasExactHistoryTable,
}: ProjectsTimelineProps) {
  const [groupBy, setGroupBy] = useState<GroupByMode>('urgency');
  const [zoom, setZoom] = useState<ZoomMode>('week');
  const [showShifts, setShowShifts] = useState(true);
  const [showGuide, setShowGuide] = useState(false);
  const [expandedIds, setExpandedIds] = useState<Set<number>>(() => new Set());
  const [spotlightStage, setSpotlightStage] = useState<TimelineStageKey | null>(null);
  const [isScrolled, setIsScrolled] = useState(false);

  // Floating inspector state
  const [inspector, setInspector] = useState<{
    data: InspectorState;
    x: number;
    y: number;
  } | null>(null);

  const scrollerRef = useRef<HTMLDivElement>(null);
  const panStateRef = useRef<{ active: boolean; startX: number; startScroll: number }>({
    active: false,
    startX: 0,
    startScroll: 0,
  });

  // Compute dynamic date bounds covering all visible projects + Today
  const { rangeStart, totalDays, months, ticks, canvasW } = useMemo(() => {
    const pxPerDay = ZOOM_PX_PER_DAY[zoom];
    let minIso = addDaysIso(todayStr, -28);
    let maxIso = addDaysIso(todayStr, 35);

    for (const p of projects) {
      const candidates = [p.startDate, p.dueDate, p.endDate, p.originalDueDate].filter(
        (d): d is string => Boolean(d),
      );
      for (const item of p.items) {
        if (item.dueDate) candidates.push(item.dueDate);
        for (const seg of item.segments) {
          candidates.push(seg.start, seg.end);
        }
      }
      for (const d of candidates) {
        if (d < minIso) minIso = d;
        if (d > maxIso) maxIso = d;
      }
    }

    // Clamp extreme outlier dates to at most 18 months before/after Today so canvas stays crisp
    const hardMin = addDaysIso(todayStr, -420);
    const hardMax = addDaysIso(todayStr, 420);
    if (minIso < hardMin) minIso = hardMin;
    if (maxIso > hardMax) maxIso = hardMax;

    const rStart = startOfMonday(addDaysIso(minIso, -10));
    const rEnd = addDaysIso(maxIso, 21);
    const tDays = Math.max(42, diffDays(rStart, rEnd));

    const monthList: { key: string; label: string; width: number }[] = [];
    const tickList: { key: string; label: string; sub: string; width: number; isTodayWeek: boolean }[] = [];

    const todayDate = parseUtcDay(todayStr);
    const endDate = parseUtcDay(rEnd);

    let cursor = parseUtcDay(rStart);
    let weekNum = 1;
    while (cursor < endDate) {
      const next = new Date(cursor.getTime() + 7 * DAY_MS);
      const clipped = next > endDate ? endDate : next;
      const span = Math.max(1, Math.round((clipped.getTime() - cursor.getTime()) / DAY_MS));
      const startDay = cursor.getUTCDate();
      const endDay = new Date(clipped.getTime() - DAY_MS).getUTCDate();
      tickList.push({
        key: `${cursor.toISOString()}-${weekNum}`,
        label: `W${weekNum}`,
        sub: zoom === 'week' ? `${startDay}–${endDay}` : '',
        width: span * pxPerDay,
        isTodayWeek: todayDate >= cursor && todayDate < clipped,
      });
      cursor = clipped;
      weekNum++;
    }

    let mCursor = parseUtcDay(rStart);
    while (mCursor < endDate) {
      const nextMonth = new Date(Date.UTC(mCursor.getUTCFullYear(), mCursor.getUTCMonth() + 1, 1));
      const clipped = nextMonth > endDate ? endDate : nextMonth;
      const span = Math.max(1, Math.round((clipped.getTime() - mCursor.getTime()) / DAY_MS));
      monthList.push({
        key: `${mCursor.getUTCFullYear()}-${mCursor.getUTCMonth()}`,
        label: mCursor.toLocaleDateString('en-US', { month: 'short', year: 'numeric', timeZone: 'UTC' }),
        width: span * pxPerDay,
      });
      mCursor = clipped;
    }

    return {
      rangeStart: rStart,
      totalDays: tDays,
      months: monthList,
      ticks: tickList,
      canvasW: Math.max(640, tDays * pxPerDay),
    };
  }, [projects, todayStr, zoom]);

  const xFor = useCallback(
    (iso: string) => {
      const clampedDays = Math.max(0, Math.min(totalDays, diffDays(rangeStart, iso)));
      return clampedDays * ZOOM_PX_PER_DAY[zoom];
    },
    [rangeStart, totalDays, zoom],
  );

  const todayX = useMemo(() => xFor(todayStr), [xFor, todayStr]);

  const scrollToToday = useCallback(
    (smooth = true) => {
      const el = scrollerRef.current;
      if (!el) return;
      const target = Math.max(0, todayX - el.clientWidth * 0.62);
      el.scrollTo({ left: target, behavior: smooth ? 'smooth' : 'auto' });
    },
    [todayX],
  );

  // Center on Today on initial load and whenever zoom changes
  useEffect(() => {
    const id = requestAnimationFrame(() => scrollToToday(false));
    return () => cancelAnimationFrame(id);
  }, [scrollToToday]);

  // Group & sort projects
  const groups = useMemo(() => {
    if (groupBy === 'urgency') {
      const order: Record<TimelineProject['statusBucket'], number> = {
        overdue: 0,
        active: 1,
        pending: 2,
        completed: 3,
        cancelled: 4,
      };
      const sorted = [...projects].sort((a, b) => {
        const diff = order[a.statusBucket] - order[b.statusBucket];
        if (diff !== 0) return diff;
        if (a.statusBucket === 'overdue') return b.overdueDays - a.overdueDays;
        return (a.dueDate ?? '9999-12-31').localeCompare(b.dueDate ?? '9999-12-31');
      });
      return [{ label: null as string | null, dot: null as string | null, meta: '', warn: false, items: sorted }];
    }

    if (groupBy === 'editor') {
      const map = new Map<string, TimelineProject[]>();
      for (const p of projects) {
        const key = p.leadName || 'Unassigned';
        const arr = map.get(key) ?? [];
        arr.push(p);
        map.set(key, arr);
      }
      return Array.from(map.entries())
        .sort((a, b) => b[1].length - a[1].length || a[0].localeCompare(b[0]))
        .map(([lead, items]) => {
          const activeCount = items.filter(x => x.statusBucket === 'overdue' || x.statusBucket === 'active').length;
          return {
            label: lead,
            dot: null,
            meta: `${items.length} ${items.length === 1 ? 'project' : 'projects'}${activeCount >= 2 ? ` · ${activeCount} concurrent` : ''}`,
            warn: activeCount >= 2,
            items,
          };
        });
    }

    const map = new Map<string, TimelineProject[]>();
    for (const p of projects) {
      const arr = map.get(p.category) ?? [];
      arr.push(p);
      map.set(p.category, arr);
    }
    return Array.from(map.entries())
      .sort((a, b) => b[1].length - a[1].length || a[0].localeCompare(b[0]))
      .map(([cat, items]) => ({
        label: cat,
        dot: CATEGORY_DOT[cat] ?? '#64748b',
        meta: `${items.length} ${items.length === 1 ? 'project' : 'projects'}`,
        warn: false,
        items,
      }));
  }, [projects, groupBy]);

  const toggleProject = useCallback((projectId: number) => {
    setExpandedIds(prev => {
      const next = new Set(prev);
      if (next.has(projectId)) next.delete(projectId);
      else next.add(projectId);
      return next;
    });
  }, []);

  const expandableProjects = useMemo(
    () => projects.filter(p => p.items.length > 0),
    [projects],
  );
  const anyExpanded = useMemo(
    () => expandableProjects.some(p => expandedIds.has(p.id)),
    [expandableProjects, expandedIds],
  );
  const allExpanded = useMemo(
    () => expandableProjects.length > 0 && expandableProjects.every(p => expandedIds.has(p.id)),
    [expandableProjects, expandedIds],
  );

  const toggleAllProjects = useCallback(() => {
    if (allExpanded) {
      setExpandedIds(new Set());
    } else {
      setExpandedIds(new Set(expandableProjects.map(p => p.id)));
    }
  }, [allExpanded, expandableProjects]);

  // Drag-to-pan handlers on the right calendar canvas
  const handleMouseDown = (e: React.MouseEvent<HTMLDivElement>) => {
    const target = e.target as HTMLElement;
    if (target.closest('button, a, [data-no-pan]')) return;
    const scroller = scrollerRef.current;
    if (!scroller) return;
    panStateRef.current = { active: true, startX: e.pageX, startScroll: scroller.scrollLeft };
    scroller.style.cursor = 'grabbing';
  };

  useEffect(() => {
    const onMove = (e: MouseEvent) => {
      if (!panStateRef.current.active || !scrollerRef.current) return;
      scrollerRef.current.scrollLeft =
        panStateRef.current.startScroll - (e.pageX - panStateRef.current.startX);
    };
    const onUp = () => {
      if (!panStateRef.current.active) return;
      panStateRef.current.active = false;
      if (scrollerRef.current) scrollerRef.current.style.cursor = '';
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
    return () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
  }, []);

  // Inspector helpers
  const showTip = useCallback((e: React.MouseEvent, data: InspectorState) => {
    setInspector({ data, x: e.clientX, y: e.clientY });
  }, []);
  const moveTip = useCallback((e: React.MouseEvent) => {
    setInspector(prev => (prev ? { ...prev, x: e.clientX, y: e.clientY } : null));
  }, []);
  const hideTip = useCallback(() => setInspector(null), []);

  // Summary counts
  const counts = useMemo(() => {
    let overdue = 0;
    let active = 0;
    let completed = 0;
    for (const p of projects) {
      if (p.statusBucket === 'overdue') overdue++;
      else if (p.statusBucket === 'completed') completed++;
      else active++;
    }
    return { overdue, active, completed };
  }, [projects]);

  const inspectorPosition = useMemo(() => {
    if (!inspector || typeof window === 'undefined') return { left: 0, top: 0 };
    const pad = 16;
    const width = 336;
    const estHeight = 210;
    let left = inspector.x + 16;
    let top = inspector.y + 14;
    if (left + width + pad > window.innerWidth) left = inspector.x - width - 16;
    if (top + estHeight + pad > window.innerHeight) top = Math.max(pad, window.innerHeight - estHeight - pad);
    return { left: Math.max(pad, left), top: Math.max(pad, top) };
  }, [inspector]);

  return (
    <div className="bg-white">
      {/* Compact Timeline Sub-Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-slate-200/80 bg-slate-50/75 px-4 py-2 sm:px-5">
        <div className="flex flex-wrap items-center gap-2">
          <label
            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600"
            onMouseEnter={e =>
              showTip(e, {
                kind: 'help',
                title: 'Group Projects',
                body: 'Sort by Urgency (overdue on top), Team Member (exposes overlapping deadlines per person), or Project Category.',
              })
            }
            onMouseMove={moveTip}
            onMouseLeave={hideTip}
          >
            <span className="hidden text-slate-500 sm:inline">Group</span>
            <select
              value={groupBy}
              onChange={e => setGroupBy(e.target.value as GroupByMode)}
              className="h-8 cursor-pointer rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 focus:border-[var(--brand)] focus:outline-none"
            >
              <option value="urgency">Urgency (Overdue first)</option>
              <option value="editor">Team Member (Overlaps)</option>
              <option value="category">Project Category</option>
            </select>
          </label>

          <label
            className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50"
            onMouseEnter={e =>
              showTip(e, {
                kind: 'help',
                title: 'Deadline Shift Markers',
                body: 'Displays an amber diamond at each project’s original due date (from due_date_changes) connected to the current deadline.',
              })
            }
            onMouseMove={moveTip}
            onMouseLeave={hideTip}
          >
            <input
              type="checkbox"
              checked={showShifts}
              onChange={e => setShowShifts(e.target.checked)}
              className="h-3.5 w-3.5 cursor-pointer accent-slate-700"
            />
            <span className="h-2 w-2 rotate-45 border-[1.5px] border-amber-600 bg-white" />
            <span>Shifts</span>
          </label>

          <button
            type="button"
            onClick={() => setShowGuide(v => !v)}
            className={cn(
              'inline-flex h-8 cursor-pointer items-center gap-1 rounded-lg border px-2.5 text-xs font-medium transition-colors',
              showGuide
                ? 'border-blue-300 bg-blue-50 text-blue-800'
                : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50 hover:text-slate-900',
            )}
          >
            <HelpCircle className="h-3.5 w-3.5" />
            <span>Guide</span>
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {expandableProjects.length > 0 && (
            <button
              type="button"
              onClick={toggleAllProjects}
              onMouseEnter={e =>
                showTip(e, {
                  kind: 'help',
                  title: 'Split / Combine All Bars',
                  body: 'Expand every project into individual per-video and per-deliverable stage bars — or fold them back into single bars.',
                })
              }
              onMouseMove={moveTip}
              onMouseLeave={hideTip}
              className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50"
            >
              <Layers className="h-3.5 w-3.5 text-slate-500" />
              <span>{allExpanded ? 'Combine all' : 'Split all'}</span>
            </button>
          )}

          <div
            className="inline-flex items-center rounded-lg border border-slate-200 bg-white p-0.5 text-xs font-medium"
            onMouseEnter={e =>
              showTip(e, {
                kind: 'help',
                title: 'Timeline Zoom Scale',
                body: 'Week gives detailed day-level inspection, Month balances quarter overview, and Term fits an entire academic year.',
              })
            }
            onMouseMove={moveTip}
            onMouseLeave={hideTip}
          >
            {(['week', 'month', 'term'] as ZoomMode[]).map(z => (
              <button
                key={z}
                type="button"
                onClick={() => setZoom(z)}
                className={cn(
                  'cursor-pointer rounded-md px-2.5 py-1 capitalize transition-colors',
                  zoom === z
                    ? 'bg-slate-800 font-semibold text-white'
                    : 'text-slate-600 hover:text-slate-900',
                )}
              >
                {z}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => scrollToToday(true)}
            onMouseEnter={e =>
              showTip(e, {
                kind: 'help',
                title: `Jump to Today (${fmtShort(todayStr)})`,
                body: 'Smoothly centers the calendar viewport on the dashed blue Today reference line.',
              })
            }
            onMouseMove={moveTip}
            onMouseLeave={hideTip}
            className="inline-flex h-8 cursor-pointer items-center rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-semibold text-slate-800 transition-colors hover:bg-slate-50"
          >
            Today
          </button>
        </div>
      </div>

      {/* Collapsible Visual Guide */}
      <div className={cn('tl-split-drawer border-b border-slate-200 bg-slate-50/70', showGuide && 'is-open')}>
        <div className="tl-split-drawer-inner">
          <div className="grid gap-3.5 px-4 py-3.5 sm:px-5 md:grid-cols-3">
            <div className="rounded-xl border border-slate-200 bg-white p-3">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">1. Project Bar</p>
              <div className="relative mt-2.5 flex h-8 items-center">
                <div className="relative flex h-8 w-[66%] items-center rounded-l-md border border-r-0 border-rose-200 bg-rose-50/80 px-2.5">
                  <span className="text-[10.5px] font-medium text-rose-900">Start &rarr; Due</span>
                  <div className="absolute inset-x-0 bottom-0 h-[2.5px] bg-rose-200/70">
                    <div className="h-full w-[45%] bg-rose-400" />
                  </div>
                </div>
                <div className="h-8 w-[2px] bg-rose-400" />
                <div className="overdue-hatch-soft flex h-8 flex-1 items-center justify-center rounded-r-md border border-l-0 border-rose-200 px-1.5">
                  <span className="text-[10px] font-semibold text-rose-800">+13d late</span>
                </div>
                <span className="absolute -top-1.5 left-[44%] h-2.5 w-2.5 -translate-x-1/2 rotate-45 border-[1.5px] border-amber-600 bg-white" />
              </div>
              <p className="mt-2 text-[11px] leading-relaxed text-slate-600">
                Solid bar = planned window. Thin bottom line = % done. Hatched tail = days past due. Amber diamond = original deadline.
              </p>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-3">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">2. Split Per-Video Stages</p>
              <div className="relative mt-2.5 flex h-7 items-stretch rounded-md border border-slate-200">
                <div className="flex w-[22%] items-center justify-center rounded-l-[5px] bg-indigo-50 text-[10px] font-semibold text-indigo-800">Taping</div>
                <div className="flex w-[36%] items-center justify-center border-l border-slate-200/90 bg-sky-100/90 text-[10px] font-semibold text-sky-900">Edit 9d</div>
                <div className="flex w-[22%] items-center justify-center border-l border-slate-200/90 bg-amber-100/90 text-[10px] font-semibold text-amber-900">Review</div>
                <div className="flex w-[20%] items-center justify-center rounded-r-[5px] border-l border-slate-200/90 bg-emerald-100/90 text-[10px] font-semibold text-emerald-900">Done</div>
                <span className="absolute -top-2 left-[44%] flex h-4 w-4 -translate-x-1/2 items-center justify-center rounded-full border border-violet-500 bg-white text-[9px] font-bold text-violet-700 shadow-2xs">♪</span>
              </div>
              <p className="mt-2 text-[11px] leading-relaxed text-slate-600">
                Click any project bar to split into individual video &amp; deliverable timelines. The top-edge <strong>♪ pin</strong> marks audio completion.
              </p>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-3">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">3. Shortcuts</p>
              <ul className="mt-2 space-y-1 text-[11px] text-slate-600">
                <li>&bull; <strong>Hover any stage pill</strong> in the bottom legend to spotlight only that stage.</li>
                <li>&bull; <strong>Click &amp; drag</strong> across the calendar grid to pan smoothly.</li>
                <li>&bull; <strong>Click any project name</strong> to jump straight into its workspace.</li>
              </ul>
            </div>
          </div>
        </div>
      </div>

      {/* Empty State */}
      {projects.length === 0 ? (
        <div className="py-16 text-center text-sm text-slate-500">
          No projects match the current filters.
        </div>
      ) : (
        /* ROCK-SOLID 2-PANE SPLIT LAYOUT (Zero horizontal scroll overlap!) */
        <div className="flex w-full bg-white select-none">
          {/* LEFT FIXED PANE */}
          <div
            className={cn(
              'relative z-20 w-[300px] shrink-0 border-r border-slate-200 bg-white transition-shadow duration-150 md:w-[448px]',
              isScrolled && 'shadow-[8px_0_18px_-12px_rgba(15,23,42,0.22)]',
            )}
          >
            {/* Left Header */}
            <div
              className="flex items-end gap-2.5 border-b border-slate-200 bg-slate-50/90 px-3.5 pb-2.5 text-[11px] font-semibold uppercase tracking-wide text-slate-500"
              style={{ height: HEADER_H }}
            >
              <div className="min-w-0 flex-1 pl-6">Project ({projects.length})</div>
              <div className="hidden w-[96px] shrink-0 md:block">Lead</div>
              <div className="w-[70px] shrink-0 text-right">Progress</div>
            </div>

            {/* Left Rows */}
            {groups.map(group => (
              <React.Fragment key={group.label ?? 'all'}>
                {group.label && (
                  <div
                    className="flex items-center gap-2 border-b border-slate-200/80 bg-slate-100/75 px-3.5 text-xs font-semibold text-slate-700"
                    style={{ height: GROUP_H }}
                  >
                    {group.dot && (
                      <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: group.dot }} />
                    )}
                    <span className="truncate">{group.label}</span>
                    <span
                      className={cn(
                        'shrink-0 rounded-full px-2 py-0.5 text-[10.5px] font-medium ring-1',
                        group.warn
                          ? 'bg-amber-50 text-amber-800 ring-amber-200'
                          : 'bg-white text-slate-500 ring-slate-200',
                      )}
                    >
                      {group.meta}
                    </span>
                  </div>
                )}

                {group.items.map(p => {
                  const isOpen = expandedIds.has(p.id);
                  const hasItems = p.items.length > 0;
                  const itemWord =
                    p.itemKind === 'deliverable'
                      ? p.totalCount === 1 ? 'deliverable' : 'deliverables'
                      : p.itemKind === 'mixed'
                        ? p.totalCount === 1 ? 'item' : 'items'
                        : p.totalCount === 1 ? 'video' : 'videos';

                  const rowTone =
                    p.statusBucket === 'overdue'
                      ? 'bg-rose-50/25 hover:bg-rose-50/45'
                      : 'bg-white hover:bg-slate-50/70';
                  const leftBorder =
                    p.statusBucket === 'overdue'
                      ? 'border-l-[3px] border-l-rose-400'
                      : 'border-l-[3px] border-l-transparent';

                  return (
                    <div key={p.id} className="border-b border-slate-200/80">
                      <div
                        role={hasItems ? 'button' : undefined}
                        tabIndex={hasItems ? 0 : undefined}
                        onClick={() => hasItems && toggleProject(p.id)}
                        onKeyDown={e => {
                          if (hasItems && (e.key === 'Enter' || e.key === ' ')) {
                            e.preventDefault();
                            toggleProject(p.id);
                          }
                        }}
                        className={cn(
                          leftBorder,
                          rowTone,
                          'flex items-center gap-2.5 px-3 transition-colors',
                          hasItems && 'cursor-pointer',
                        )}
                        style={{ height: PARENT_H }}
                      >
                        <div className="flex min-w-0 flex-1 items-center gap-1.5">
                          <span
                            className={cn(
                              'inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-md text-slate-400 transition-transform duration-200',
                              !hasItems && 'opacity-25',
                              isOpen ? 'rotate-90 bg-slate-100 text-slate-700' : hasItems && 'hover:bg-slate-100',
                            )}
                          >
                            <ChevronRight className="h-3.5 w-3.5" />
                          </span>

                          {p.statusBucket === 'overdue' ? (
                            <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-rose-500" />
                          ) : p.statusBucket === 'completed' || p.allItemsDone ? (
                            <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
                          ) : p.statusBucket === 'pending' ? (
                            <PauseCircle className="h-3.5 w-3.5 shrink-0 text-amber-500" />
                          ) : p.statusBucket === 'cancelled' ? (
                            <XCircle className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                          ) : (
                            <Clock className="h-3.5 w-3.5 shrink-0 text-blue-500" />
                          )}

                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-1">
                              <Link
                                href={`/projects/${p.id}`}
                                onClick={e => e.stopPropagation()}
                                className="group inline-flex min-w-0 items-center gap-1 truncate text-[13px] font-semibold leading-snug text-slate-900 hover:text-[var(--brand)]"
                                title={p.name}
                              >
                                <span className="truncate">{p.name}</span>
                                <ArrowUpRight className="h-3 w-3 shrink-0 text-slate-400 opacity-0 transition-opacity group-hover:opacity-100" />
                              </Link>
                            </div>
                            <div className="mt-0.5 flex items-center gap-1.5 whitespace-nowrap text-[11px] text-slate-500">
                              <span
                                className="h-1.5 w-1.5 shrink-0 rounded-full"
                                style={{ background: CATEGORY_DOT[p.category] ?? '#64748b' }}
                              />
                              <span className="truncate">{p.category}</span>
                              <span className="text-slate-300">&middot;</span>
                              <span>
                                {p.totalCount} {itemWord}
                              </span>
                              {p.statusBucket === 'overdue' && p.overdueDays > 0 && (
                                <span className="rounded bg-rose-100/90 px-1.5 py-px text-[10px] font-semibold text-rose-700 tabular-nums">
                                  {p.overdueDays}d late
                                </span>
                              )}
                              {p.outOfYearTerm && (
                                <span
                                  className="rounded bg-amber-50 px-1.5 py-px text-[10px] font-medium text-amber-800 ring-1 ring-amber-200/80"
                                  title={`Term ${p.outOfYearTerm.term}`}
                                >
                                  {p.outOfYearTerm.term}
                                </span>
                              )}
                            </div>
                          </div>
                        </div>

                        {/* Lead */}
                        <div className="hidden w-[96px] shrink-0 items-center gap-1.5 md:flex" title={p.leadName}>
                          <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-slate-100 text-[10px] font-semibold text-slate-600 ring-1 ring-slate-200/80">
                            {p.leadInitials}
                          </span>
                          <span className="truncate text-xs text-slate-700">{shortPersonName(p.leadName)}</span>
                        </div>

                        {/* Progress */}
                        <div
                          className="w-[70px] shrink-0 text-right"
                          onMouseEnter={e => showTip(e, { kind: 'progress', project: p })}
                          onMouseMove={moveTip}
                          onMouseLeave={hideTip}
                        >
                          <div className="flex items-baseline justify-end gap-1 tabular-nums">
                            {p.totalCount > 0 && (
                              <span className="text-[10px] text-slate-400">
                                {p.doneCount}/{p.totalCount}
                              </span>
                            )}
                            <span
                              className={cn(
                                'text-xs font-semibold',
                                p.progress === 100
                                  ? 'text-emerald-700'
                                  : p.statusBucket === 'overdue'
                                    ? 'text-rose-700'
                                    : 'text-slate-700',
                              )}
                            >
                              {p.progress}%
                            </span>
                          </div>
                          <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-slate-200/80">
                            <div
                              className={cn(
                                'h-full rounded-full',
                                p.progress === 100
                                  ? 'bg-emerald-500'
                                  : p.statusBucket === 'overdue'
                                    ? 'bg-rose-400'
                                    : 'bg-blue-500',
                              )}
                              style={{ width: `${p.progress}%` }}
                            />
                          </div>
                        </div>
                      </div>

                      {/* Left Child Drawer (Lockstep height with Right Drawer) */}
                      {hasItems && (
                        <div className={cn('tl-split-drawer', isOpen && 'is-open')}>
                          <div className="tl-split-drawer-inner bg-slate-50/75">
                            {p.items.map((item, idx) => {
                              const isLast = idx === p.items.length - 1;
                              const pillStyle =
                                item.status === 'Done'
                                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                  : item.status === 'Review'
                                    ? 'bg-amber-50 text-amber-800 border-amber-200'
                                    : item.isOverdue
                                      ? 'bg-rose-50 text-rose-700 border-rose-200'
                                      : 'bg-slate-100 text-slate-600 border-slate-200';
                              return (
                                <div
                                  key={`${item.kind}-${item.id}`}
                                  className="relative flex items-center justify-between gap-2 border-t border-slate-200/60 pl-9 pr-3"
                                  style={{ height: CHILD_H }}
                                >
                                  <span
                                    className={cn(
                                      'pointer-events-none absolute left-[22px] top-0 w-px bg-slate-300/80',
                                      isLast ? 'h-1/2' : 'bottom-0',
                                    )}
                                  />
                                  <span className="pointer-events-none absolute left-[22px] top-1/2 h-px w-3 bg-slate-300/80" />
                                  <div className="flex min-w-0 flex-1 items-center gap-2">
                                    <span className="text-[10px] font-semibold text-slate-400 tabular-nums">
                                      {String(idx + 1).padStart(2, '0')}
                                    </span>
                                    <span className="truncate text-xs font-medium text-slate-700" title={item.title}>
                                      {item.title}
                                    </span>
                                  </div>
                                  <span
                                    className={cn(
                                      'shrink-0 rounded-full border px-2 py-0.5 text-[10px] font-medium',
                                      pillStyle,
                                    )}
                                  >
                                    {item.isOverdue ? 'Overdue' : item.status}
                                  </span>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </React.Fragment>
            ))}
          </div>

          {/* RIGHT INDEPENDENTLY SCROLLABLE TIMELINE CANVAS */}
          <div
            ref={scrollerRef}
            onScroll={e => setIsScrolled(e.currentTarget.scrollLeft > 4)}
            onMouseDown={handleMouseDown}
            className="timeline-scroll relative min-w-0 flex-1 overflow-x-auto bg-white"
          >
            <div className="relative" style={{ width: canvasW }}>
              {/* Calendar Header */}
              <div
                className="relative border-b border-slate-200 bg-slate-50/90"
                style={{ height: HEADER_H }}
              >
                <div className="flex border-b border-slate-200/80" style={{ height: 28 }}>
                  {months.map(m => (
                    <div
                      key={m.key}
                      className="flex items-center justify-center overflow-hidden border-r border-slate-200/80 text-xs font-semibold text-slate-700"
                      style={{ width: m.width }}
                    >
                      <span className="truncate px-1">{m.label}</span>
                    </div>
                  ))}
                </div>
                <div className="relative flex" style={{ height: 31 }}>
                  {ticks.map(t => (
                    <div
                      key={t.key}
                      className={cn(
                        'flex flex-col items-center justify-center overflow-hidden border-r border-slate-100 leading-tight',
                        t.isTodayWeek ? 'bg-blue-50/80 font-semibold text-blue-700' : 'text-slate-500',
                      )}
                      style={{ width: t.width }}
                    >
                      <div className="text-[10.5px] font-semibold">{t.label}</div>
                      {t.sub && <div className="text-[9.5px] opacity-80">{t.sub}</div>}
                    </div>
                  ))}
                  <div
                    className="pointer-events-auto absolute -bottom-2.5 z-30 -translate-x-1/2 cursor-help rounded-full bg-blue-600 px-2 py-0.5 text-[10px] font-semibold text-white shadow-xs ring-2 ring-white"
                    style={{ left: todayX }}
                    onMouseEnter={e =>
                      showTip(e, {
                        kind: 'help',
                        title: `Today · ${fmtShort(todayStr)}`,
                        body: 'Current date reference line. Projects with unfinished team-owed work past their due date show a soft hatched overrun up to Today.',
                      })
                    }
                    onMouseMove={moveTip}
                    onMouseLeave={hideTip}
                  >
                    Today &middot; {fmtShort(todayStr)}
                  </div>
                </div>
              </div>

              {/* Rows + Continuous Today Line */}
              <div className="relative">
                <div
                  className="pointer-events-none absolute top-0 bottom-0 z-20 border-l-[1.5px] border-dashed border-blue-500/70"
                  style={{ left: todayX }}
                />

                {groups.map(group => (
                  <React.Fragment key={group.label ?? 'all'}>
                    {group.label && (
                      <div
                        className="relative border-b border-slate-200/80 bg-slate-100/50"
                        style={{ height: GROUP_H }}
                      >
                        <GridBackground ticks={ticks} />
                      </div>
                    )}

                    {group.items.map(p => {
                      const isOpen = expandedIds.has(p.id);
                      const hasItems = p.items.length > 0;
                      const startX = xFor(p.startDate);
                      const dueX = p.dueDate ? xFor(p.dueDate) : xFor(p.endDate);
                      const endX = xFor(p.endDate);
                      const origDueX = p.originalDueDate ? xFor(p.originalDueDate) : null;

                      const plannedW = Math.max(34, dueX - startX);
                      const overrunW = p.statusBucket === 'overdue' ? Math.max(24, todayX - dueX) : 0;
                      const completedW = p.statusBucket === 'completed' ? Math.max(40, endX - startX) : 0;
                      const earlyBufferW =
                        p.statusBucket === 'completed' && p.earlyDays > 0 ? Math.max(0, dueX - endX) : 0;
                      const totalBarW =
                        p.statusBucket === 'overdue'
                          ? plannedW + overrunW
                          : p.statusBucket === 'completed'
                            ? completedW
                            : plannedW;

                      const isNarrow = (p.statusBucket === 'completed' ? completedW : plannedW) < 158;
                      const barDateLabel = p.dueDate
                        ? p.statusBucket === 'completed'
                          ? `${fmtShort(p.startDate)} – ${fmtShort(p.endDate)}`
                          : `${fmtShort(p.startDate)} – ${fmtShort(p.dueDate)}`
                        : `${fmtShort(p.startDate)} – No due date`;

                      const rowTone =
                        p.statusBucket === 'overdue'
                          ? 'bg-rose-50/25 hover:bg-rose-50/45'
                          : 'bg-white hover:bg-slate-50/70';
                      const beamColor =
                        p.statusBucket === 'overdue'
                          ? 'bg-rose-300'
                          : p.statusBucket === 'completed' || p.allItemsDone
                            ? 'bg-emerald-300'
                            : p.statusBucket === 'pending' || p.statusBucket === 'cancelled'
                              ? 'bg-slate-300'
                              : 'bg-blue-300';

                      return (
                        <div key={p.id} className="border-b border-slate-200/80">
                          {/* Right Parent Bar Track */}
                          <div className={cn('relative flex items-center', rowTone)} style={{ height: PARENT_H }}>
                            <GridBackground ticks={ticks} />

                            {earlyBufferW > 4 && !isOpen && (
                              <div
                                className="pointer-events-none absolute top-1/2 z-10 h-6 -translate-y-1/2 rounded-r-lg border border-l-0 border-dashed border-emerald-300 bg-emerald-50/35"
                                style={{ left: endX, width: earlyBufferW }}
                              />
                            )}

                            <div
                              role={hasItems ? 'button' : undefined}
                              tabIndex={hasItems ? 0 : undefined}
                              data-no-pan
                              onClick={() => hasItems && toggleProject(p.id)}
                              onKeyDown={e => {
                                if (hasItems && (e.key === 'Enter' || e.key === ' ')) {
                                  e.preventDefault();
                                  toggleProject(p.id);
                                }
                              }}
                              className={cn(
                                'tl-parent-wrap relative z-10 flex items-center',
                                hasItems && 'cursor-pointer',
                                isOpen ? 'is-split h-4' : 'h-8',
                              )}
                              style={{ left: startX, width: totalBarW }}
                            >
                              {isOpen ? (
                                <div
                                  className={cn('relative h-[6px] w-full rounded-full', beamColor)}
                                  onMouseEnter={e => showTip(e, { kind: 'project', project: p })}
                                  onMouseMove={moveTip}
                                  onMouseLeave={hideTip}
                                >
                                  <span className={cn('tl-bracket-cap left-0', beamColor)} />
                                  <span className={cn('tl-bracket-cap right-0', beamColor)} />
                                </div>
                              ) : p.statusBucket === 'overdue' ? (
                                <div className="flex h-8 w-full overflow-hidden rounded-lg">
                                  <div
                                    className="relative flex h-full items-center justify-between gap-2 border border-r-0 border-rose-200 bg-rose-50/90 px-3 text-rose-950"
                                    style={{ width: plannedW }}
                                    onMouseEnter={e => showTip(e, { kind: 'project', project: p })}
                                    onMouseMove={moveTip}
                                    onMouseLeave={hideTip}
                                  >
                                    <div className="flex min-w-0 items-center gap-2">
                                      {!isNarrow && (
                                        <span className="truncate text-[11.5px] font-medium tabular-nums">
                                          {barDateLabel}
                                        </span>
                                      )}
                                      {plannedW >= 245 && p.totalCount > 0 && (
                                        <span className="shrink-0 rounded bg-white/80 px-1.5 py-0.5 text-[10px] font-semibold text-rose-800 ring-1 ring-rose-200/80 tabular-nums">
                                          {p.doneCount}/{p.totalCount}
                                        </span>
                                      )}
                                    </div>
                                    <div className="pointer-events-none absolute inset-x-0 bottom-0 h-[2.5px] bg-rose-200/70">
                                      <div className="h-full bg-rose-400" style={{ width: `${p.progress}%` }} />
                                    </div>
                                  </div>
                                  <div className="h-full w-[2px] shrink-0 bg-rose-400" />
                                  <div
                                    className="overdue-hatch-soft flex h-full flex-1 items-center justify-center border border-l-0 border-rose-200 px-2"
                                    onMouseEnter={e => {
                                      e.stopPropagation();
                                      showTip(e, { kind: 'overrun', project: p });
                                    }}
                                    onMouseMove={moveTip}
                                    onMouseLeave={hideTip}
                                  >
                                    <span className="whitespace-nowrap text-[10.5px] font-semibold text-rose-800 tabular-nums">
                                      {overrunW >= 88 ? `+${p.overdueDays}d late` : `+${p.overdueDays}d`}
                                    </span>
                                  </div>
                                </div>
                              ) : p.statusBucket === 'completed' || p.allItemsDone ? (
                                <div
                                  className="relative flex h-8 w-full items-center justify-between gap-2 overflow-hidden rounded-lg border border-emerald-200 bg-emerald-50/90 px-3 text-emerald-950"
                                  onMouseEnter={e => showTip(e, { kind: 'project', project: p })}
                                  onMouseMove={moveTip}
                                  onMouseLeave={hideTip}
                                >
                                  <div className="flex min-w-0 items-center gap-1.5">
                                    <span className="text-xs font-bold text-emerald-600">&#10003;</span>
                                    {!isNarrow && (
                                      <span className="truncate text-[11.5px] font-medium tabular-nums">
                                        {barDateLabel}
                                      </span>
                                    )}
                                  </div>
                                  <div className="flex shrink-0 items-center gap-1.5">
                                    {p.earlyDays > 0 && completedW >= 220 && (
                                      <span className="rounded bg-white/85 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-700 ring-1 ring-emerald-200 tabular-nums">
                                        {p.earlyDays}d early
                                      </span>
                                    )}
                                    {hasItems && (
                                      <span className="tl-split-hint text-[10px] font-semibold text-emerald-700">
                                        Split &#9662;
                                      </span>
                                    )}
                                  </div>
                                  <div className="pointer-events-none absolute inset-x-0 bottom-0 h-[2.5px] bg-emerald-400" />
                                </div>
                              ) : (
                                <div
                                  className={cn(
                                    'relative flex h-8 w-full items-center justify-between gap-2 overflow-hidden rounded-lg border px-3',
                                    p.statusBucket === 'pending' || p.statusBucket === 'cancelled'
                                      ? 'border-slate-200 bg-slate-100/85 text-slate-700'
                                      : 'border-sky-200 bg-sky-50/90 text-slate-800',
                                  )}
                                  onMouseEnter={e => showTip(e, { kind: 'project', project: p })}
                                  onMouseMove={moveTip}
                                  onMouseLeave={hideTip}
                                >
                                  <div className="flex min-w-0 items-center gap-2">
                                    {!isNarrow && (
                                      <span className="truncate text-[11.5px] font-medium tabular-nums">
                                        {barDateLabel}
                                      </span>
                                    )}
                                    {plannedW >= 245 && p.totalCount > 0 && (
                                      <span className="shrink-0 rounded bg-white/85 px-1.5 py-0.5 text-[10px] font-semibold text-slate-600 ring-1 ring-sky-200/80 tabular-nums">
                                        {p.doneCount}/{p.totalCount}
                                      </span>
                                    )}
                                  </div>
                                  {hasItems && (
                                    <span className="tl-split-hint shrink-0 text-[10px] font-semibold text-blue-700">
                                      Split &#9662;
                                    </span>
                                  )}
                                  <div className="pointer-events-none absolute inset-x-0 bottom-0 h-[2.5px] bg-sky-200/80">
                                    <div className="h-full bg-blue-500" style={{ width: `${p.progress}%` }} />
                                  </div>
                                </div>
                              )}
                            </div>

                            {/* Outside overflow label when bar is too narrow */}
                            {isNarrow && !isOpen && (
                              <span
                                className="pointer-events-none absolute z-10 whitespace-nowrap text-[11px] font-medium text-slate-600 tabular-nums"
                                style={{ left: startX + totalBarW + 8 }}
                              >
                                {barDateLabel}
                                {p.statusBucket === 'overdue' ? ` · +${p.overdueDays}d` : ''}
                              </span>
                            )}

                            {/* Top-edge Original Deadline Shift Pin (from due_date_changes) */}
                            {showShifts && origDueX !== null && (
                              <>
                                <div
                                  className="pointer-events-none absolute top-[10px] z-20"
                                  style={{
                                    left: Math.min(origDueX, dueX),
                                    width: Math.max(4, Math.abs(dueX - origDueX)),
                                  }}
                                >
                                  <div className="w-full border-t-[1.5px] border-dashed border-amber-500/75" />
                                </div>
                                <button
                                  type="button"
                                  data-no-pan
                                  className="tl-milestone-pin absolute top-[5px] z-25 h-3 w-3 -translate-x-1/2 rotate-45 cursor-help rounded-[2px] border-[1.5px] border-amber-600 bg-white shadow-2xs"
                                  style={{ left: origDueX }}
                                  onMouseEnter={e => showTip(e, { kind: 'shift', project: p })}
                                  onMouseMove={moveTip}
                                  onMouseLeave={hideTip}
                                  aria-label={`Original deadline ${fmtShort(p.originalDueDate!)}`}
                                />
                                <span
                                  className="pointer-events-none absolute top-[8px] z-20 h-1.5 w-1.5 -translate-x-1/2 rounded-full bg-amber-500"
                                  style={{ left: dueX }}
                                />
                              </>
                            )}
                          </div>

                          {/* Right Child Drawer (Lockstep height + Liquid FLIP Split/Fuse) */}
                          {hasItems && (
                            <div className={cn('tl-split-drawer', isOpen && 'is-open')}>
                              <div className="tl-split-drawer-inner bg-slate-50/45">
                                {p.items.map((item, idx) => {
                                  const firstSeg = item.segments[0];
                                  const lastSeg = item.segments[item.segments.length - 1];
                                  if (!firstSeg || !lastSeg) return null;

                                  const itemLeft = xFor(firstSeg.start);
                                  const itemRight = Math.max(itemLeft + 26, xFor(lastSeg.end));
                                  const itemW = itemRight - itemLeft;
                                  const totalItemDays = Math.max(1, diffDays(firstSeg.start, lastSeg.end));
                                  const itemDueX = item.dueDate ? xFor(item.dueDate) : null;

                                  const dx = Math.round(startX - itemLeft);
                                  const dy = -(idx * CHILD_H + 30);
                                  const sx = Number(
                                    Math.max(0.25, Math.min(2.5, totalBarW / Math.max(26, itemW))).toFixed(3),
                                  );
                                  const delay = isOpen ? Math.min(240, idx * 24) : 0;

                                  const audioPipLeft = item.audioDoneAt
                                    ? Math.max(8, Math.min(itemW - 8, xFor(item.audioDoneAt) - itemLeft))
                                    : null;

                                  return (
                                    <div
                                      key={`${item.kind}-${item.id}`}
                                      className="relative flex items-center border-t border-slate-200/60"
                                      style={{ height: CHILD_H }}
                                    >
                                      <GridBackground ticks={ticks} />

                                      {itemDueX !== null && (
                                        <div
                                          data-no-pan
                                          className={cn(
                                            'absolute top-1.5 bottom-1.5 z-10 w-[1.5px] cursor-help rounded-full',
                                            item.isOverdue ? 'bg-rose-300' : 'bg-slate-300/80',
                                          )}
                                          style={{ left: itemDueX }}
                                          onMouseEnter={e => showTip(e, { kind: 'itemDue', project: p, item })}
                                          onMouseMove={moveTip}
                                          onMouseLeave={hideTip}
                                        />
                                      )}

                                      <div
                                        data-no-pan
                                        className={cn(
                                          'tl-child-bar relative z-15 flex h-[24px] items-stretch rounded-md border border-slate-300/80 bg-white',
                                          isOpen ? 'is-expanded' : 'is-converged',
                                        )}
                                        style={
                                          {
                                            left: itemLeft,
                                            width: itemW,
                                            '--dx': `${dx}px`,
                                            '--dy': `${dy}px`,
                                            '--sx': String(sx),
                                            transitionDelay: `${delay}ms`,
                                          } as React.CSSProperties
                                        }
                                      >
                                        <div className="flex h-full w-full overflow-hidden rounded-[5px]">
                                          {item.segments.map((seg, sIdx) => {
                                            const segDays = Math.max(1, diffDays(seg.start, seg.end));
                                            const pct = (segDays / totalItemDays) * 100;
                                            const segPx = (pct / 100) * itemW;
                                            const meta = STAGE_META[seg.stage];
                                            const isOverdueSeg = seg.stage === 'overdue';
                                            const showLabel = segPx >= 46;
                                            const labelText =
                                              segPx >= 72 ? `${meta.short} ${segDays}d` : `${segDays}d`;

                                            const dimmed =
                                              spotlightStage !== null && spotlightStage !== seg.stage;
                                            const matched = spotlightStage === seg.stage;

                                            return (
                                              <div
                                                key={`${seg.stage}-${sIdx}`}
                                                className={cn(
                                                  'tl-seg-slice flex h-full cursor-pointer items-center justify-center overflow-hidden px-1',
                                                  isOverdueSeg && 'overdue-hatch-soft',
                                                  sIdx > 0 && 'border-l border-slate-300/70',
                                                  dimmed && 'opacity-25',
                                                  matched && 'ring-1 ring-inset ring-slate-700/50',
                                                )}
                                                style={{
                                                  width: `${pct}%`,
                                                  background: isOverdueSeg ? undefined : meta.bg,
                                                  color: meta.ink,
                                                }}
                                                onMouseEnter={e =>
                                                  showTip(e, {
                                                    kind: 'segment',
                                                    project: p,
                                                    item,
                                                    segment: seg,
                                                  })
                                                }
                                                onMouseMove={moveTip}
                                                onMouseLeave={hideTip}
                                              >
                                                {showLabel && (
                                                  <span className="pointer-events-none truncate text-[10px] font-semibold tabular-nums">
                                                    {labelText}
                                                  </span>
                                                )}
                                              </div>
                                            );
                                          })}
                                        </div>

                                        {/* Top-edge Audio Done Pin (never covers bar text!) */}
                                        {audioPipLeft !== null && (
                                          <button
                                            type="button"
                                            data-no-pan
                                            className="tl-milestone-pin absolute -top-[8px] z-25 flex h-[15px] w-[15px] -translate-x-1/2 cursor-help items-center justify-center rounded-full border border-violet-500 bg-white text-[9px] font-bold text-violet-700 shadow-2xs"
                                            style={{ left: audioPipLeft }}
                                            onMouseEnter={e => {
                                              e.stopPropagation();
                                              showTip(e, { kind: 'audio', project: p, item });
                                            }}
                                            onMouseMove={moveTip}
                                            onMouseLeave={hideTip}
                                            aria-label={`Audio done ${fmtShort(item.audioDoneAt!)}`}
                                          >
                                            ♪
                                          </button>
                                        )}
                                      </div>
                                    </div>
                                  );
                                })}
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </React.Fragment>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Interactive Stage Legend (Smoothly reveals when >=1 project is expanded) */}
      <div
        className={cn(
          'tl-split-drawer border-t border-slate-200 bg-slate-50/75',
          anyExpanded && 'is-open',
        )}
      >
        <div className="tl-split-drawer-inner">
          <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 text-xs sm:px-5">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="mr-1 font-semibold text-slate-700">Stages:</span>
              {LEGEND_STAGES.map(stage => {
                const meta = STAGE_META[stage];
                return (
                  <button
                    key={stage}
                    type="button"
                    onMouseEnter={e => {
                      setSpotlightStage(stage);
                      showTip(e, { kind: 'stageLegend', stage });
                    }}
                    onMouseMove={moveTip}
                    onMouseLeave={() => {
                      setSpotlightStage(null);
                      hideTip();
                    }}
                    className={cn(
                      'inline-flex cursor-pointer items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-medium transition hover:shadow-2xs',
                      stage === 'overdue' ? 'overdue-hatch-soft border-rose-200 text-rose-800' : meta.pillClass,
                    )}
                  >
                    {meta.label}
                  </button>
                );
              })}
              <span
                className="inline-flex cursor-help items-center gap-1 rounded-full border border-violet-200 bg-white px-2 py-0.5 text-[11px] font-medium text-violet-700"
                onMouseEnter={e =>
                  showTip(e, {
                    kind: 'help',
                    title: 'Audio Done Milestone (♪)',
                    body: 'Placed on the top edge of video bars at the date the Sound Engineer marked audio complete (audio_done_at).',
                  })
                }
                onMouseMove={moveTip}
                onMouseLeave={hideTip}
              >
                <span className="font-bold">♪</span> Audio done
              </span>
            </div>
            <span className="text-[11px] text-slate-400">
              Hover any stage pill to spotlight
              {!hasExactHistoryTable && ' · Legacy items use recorded delivery & review dates'}
            </span>
          </div>
        </div>
      </div>

      {/* Calm Footer Legend & Summary */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 bg-white px-4 py-2.5 text-xs text-slate-500 sm:px-5">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-flex h-3 w-6 overflow-hidden rounded border border-rose-200 bg-rose-50">
              <span className="h-full w-3.5 border-r border-rose-400" />
              <span className="overdue-hatch-soft h-full flex-1" />
            </span>
            Overdue
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="relative inline-block h-3 w-5 overflow-hidden rounded border border-sky-200 bg-sky-50">
              <span className="absolute inset-x-0 bottom-0 h-[2.5px] w-3 bg-blue-500" />
            </span>
            In Progress
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-3 w-5 rounded border border-emerald-200 bg-emerald-50" />
            Completed
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rotate-45 border-[1.5px] border-amber-600 bg-white" />
            Original due
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-3.5 w-0 border-l-2 border-dashed border-blue-500" />
            Today ({fmtShort(todayStr)})
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2 font-medium text-slate-600 tabular-nums">
          <span>
            {projects.length} {projects.length === 1 ? 'project' : 'projects'}
          </span>
          <span className="text-slate-300">|</span>
          <span className="text-rose-700">{counts.overdue} overdue</span>
          <span className="text-slate-300">&middot;</span>
          <span className="text-blue-700">{counts.active} active</span>
          <span className="text-slate-300">&middot;</span>
          <span className="text-emerald-700">{counts.completed} completed</span>
        </div>
      </div>

      {/* Floating Contextual Hover Inspector */}
      {inspector && (
        <div
          className="pointer-events-none fixed z-50 w-[336px] rounded-xl border border-slate-200 bg-white/98 p-3.5 shadow-[0_14px_34px_-8px_rgba(15,23,42,0.22)] backdrop-blur-md"
          style={{ left: inspectorPosition.left, top: inspectorPosition.top }}
        >
          <InspectorBody
            state={inspector.data}
            isOpen={
              'project' in inspector.data ? expandedIds.has(inspector.data.project.id) : false
            }
            todayStr={todayStr}
          />
        </div>
      )}
    </div>
  );
}

function GridBackground({
  ticks,
}: {
  ticks: { key: string; width: number; isTodayWeek: boolean }[];
}) {
  let left = 0;
  return (
    <>
      {ticks.map(t => {
        const curLeft = left;
        left += t.width;
        return (
          <div
            key={t.key}
            className={cn(
              'pointer-events-none absolute top-0 bottom-0 border-r border-slate-100',
              t.isTodayWeek && 'bg-blue-50/35',
            )}
            style={{ left: curLeft, width: t.width }}
          />
        );
      })}
    </>
  );
}

function InspectorBody({
  state,
  isOpen,
  todayStr,
}: {
  state: InspectorState;
  isOpen: boolean;
  todayStr: string;
}) {
  if (state.kind === 'help') {
    return (
      <>
        <p className="text-xs font-semibold text-slate-900">{state.title}</p>
        <p className="mt-1 text-[11.5px] leading-relaxed text-slate-600">{state.body}</p>
      </>
    );
  }

  if (state.kind === 'stageLegend') {
    const meta = STAGE_META[state.stage];
    return (
      <>
        <div className="flex items-center gap-2">
          <span
            className={cn(
              'h-3 w-3 rounded-sm border',
              state.stage === 'overdue' && 'overdue-hatch-soft border-rose-300',
            )}
            style={
              state.stage === 'overdue'
                ? undefined
                : { background: meta.bg, borderColor: meta.border }
            }
          />
          <p className="text-xs font-semibold text-slate-900">{meta.label}</p>
        </div>
        <p className="mt-1 text-[11.5px] leading-relaxed text-slate-600">{meta.desc}</p>
        <p className="mt-1.5 text-[11px] font-medium text-blue-700">
          Spotlighting all matching segments above
        </p>
      </>
    );
  }

  if (state.kind === 'project') {
    const p = state.project;
    const itemWord =
      p.itemKind === 'deliverable'
        ? 'deliverables'
        : p.itemKind === 'mixed'
          ? 'items'
          : 'videos';

    return (
      <>
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <p className="text-[11px] font-medium text-slate-500">
              {p.category}
              {p.unit ? ` · ${p.unit}` : ''}
            </p>
            <p className="text-[13px] font-semibold leading-snug text-slate-900">{p.name}</p>
          </div>
          <span
            className={cn(
              'shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold ring-1',
              p.statusBucket === 'overdue'
                ? 'bg-rose-50 text-rose-700 ring-rose-200'
                : p.statusBucket === 'completed' || p.allItemsDone
                  ? 'bg-emerald-50 text-emerald-700 ring-emerald-200'
                  : 'bg-sky-50 text-sky-800 ring-sky-200',
            )}
          >
            {p.statusBucket === 'overdue'
              ? `+${p.overdueDays}d late`
              : p.statusBucket === 'completed'
                ? p.earlyDays > 0
                  ? `${p.earlyDays}d early`
                  : 'Completed'
                : p.allItemsDone
                  ? 'All done'
                  : p.waitingLecturer
                    ? 'In review'
                    : `${p.progress}%`}
          </span>
        </div>

        <div className="mt-2 space-y-1 rounded-lg border border-slate-200/80 bg-slate-50 px-2.5 py-2 text-xs text-slate-600">
          <div className="flex justify-between gap-2">
            <span>Lead</span>
            <strong className="truncate text-slate-800">{p.leadName}</strong>
          </div>
          <div className="flex justify-between gap-2">
            <span>Window</span>
            <strong className="tabular-nums text-slate-800">
              {fmtShortWithYear(p.startDate)} &rarr; {p.dueDate ? fmtShortWithYear(p.dueDate) : 'No due date'}
            </strong>
          </div>
          <div className="flex justify-between gap-2">
            <span>Progress</span>
            <strong className="tabular-nums text-slate-800">
              {p.totalCount > 0 ? `${p.doneCount} of ${p.totalCount} ${itemWord}` : p.rawStatus}
            </strong>
          </div>
          {p.originalDueDate && p.dueDate && (
            <div className="flex justify-between gap-2 border-t border-slate-200/80 pt-1 text-[11px] text-amber-800">
              <span>Original due</span>
              <strong className="tabular-nums">
                {fmtShortWithYear(p.originalDueDate)} ({diffDays(p.originalDueDate, p.dueDate) > 0 ? '+' : ''}
                {diffDays(p.originalDueDate, p.dueDate)}d)
              </strong>
            </div>
          )}
        </div>

        {p.items.length > 0 && (
          <p className="mt-2 border-t border-slate-100 pt-2 text-[11px] font-semibold text-blue-700">
            {isOpen
              ? `Click to combine ${p.items.length} ${itemWord} back into 1 bar`
              : `Click to split into ${p.items.length} colour-coded ${itemWord}`}
          </p>
        )}
      </>
    );
  }

  if (state.kind === 'overrun') {
    const p = state.project;
    const remaining = Math.max(0, p.totalCount - p.doneCount);
    return (
      <>
        <p className="text-xs font-semibold text-rose-800">
          Past Due Overrun (+{p.overdueDays} {p.overdueDays === 1 ? 'day' : 'days'})
        </p>
        <p className="mt-1 text-xs leading-relaxed text-slate-600">
          Deadline passed on <strong>{p.dueDate ? fmtShortWithYear(p.dueDate) : '—'}</strong>.{' '}
          {p.totalCount > 0 ? (
            <>
              <strong>
                {remaining} of {p.totalCount}
              </strong>{' '}
              items are still unfinished as of Today ({fmtShort(todayStr)}).
            </>
          ) : (
            <>This project is still open as of Today ({fmtShort(todayStr)}).</>
          )}
        </p>
        {p.items.length > 0 && (
          <p className="mt-2 text-[11px] font-semibold text-blue-700">
            Click bar to inspect which items are overdue &rarr;
          </p>
        )}
      </>
    );
  }

  if (state.kind === 'shift') {
    const p = state.project;
    const drift = p.originalDueDate && p.dueDate ? diffDays(p.originalDueDate, p.dueDate) : 0;
    return (
      <>
        <p className="text-xs font-semibold text-slate-900">
          Deadline Rescheduled ({p.rescheduleCount}&times;)
        </p>
        <div className="mt-1.5 space-y-1 rounded-lg border border-amber-200/80 bg-amber-50/60 px-2.5 py-2 text-xs text-slate-700">
          <div className="flex justify-between">
            <span>Original due</span>
            <strong>{p.originalDueDate ? fmtShortWithYear(p.originalDueDate) : '—'}</strong>
          </div>
          <div className="flex justify-between">
            <span>Current due</span>
            <strong>
              {p.dueDate ? fmtShortWithYear(p.dueDate) : '—'} ({drift > 0 ? `+${drift}d` : `${drift}d`})
            </strong>
          </div>
        </div>
        <p className="mt-1.5 text-[11px] text-slate-500">
          Recorded automatically in <code>due_date_changes</code>.
        </p>
      </>
    );
  }

  if (state.kind === 'progress') {
    const p = state.project;
    const reviewC = p.items.filter(i => i.status === 'Review').length;
    const overdueC = p.items.filter(i => i.isOverdue).length;
    const activeC = Math.max(0, p.totalCount - p.doneCount - reviewC);
    return (
      <>
        <p className="text-xs font-semibold text-slate-900">{p.name}</p>
        <p className="mt-1 text-xs text-slate-600">
          {p.doneCount} of {p.totalCount} completed ({p.progress}%)
        </p>
        <div className="mt-2 grid grid-cols-2 gap-1.5 text-[11px]">
          <div className="rounded bg-emerald-50 px-2 py-1 text-emerald-800">
            Done: <strong>{p.doneCount}</strong>
          </div>
          <div className="rounded bg-amber-50 px-2 py-1 text-amber-800">
            In Review: <strong>{reviewC}</strong>
          </div>
          <div className="rounded bg-sky-50 px-2 py-1 text-sky-800">
            In Production: <strong>{activeC}</strong>
          </div>
          <div className="rounded bg-rose-50 px-2 py-1 text-rose-800">
            Overdue Items: <strong>{overdueC}</strong>
          </div>
        </div>
      </>
    );
  }

  if (state.kind === 'audio') {
    const { item } = state;
    return (
      <>
        <p className="text-xs font-semibold text-violet-900">♪ Audio Mixing Completed</p>
        <p className="mt-1 text-xs text-slate-600">
          Sound Engineer marked audio done for <strong>{item.title}</strong> on{' '}
          <strong>{item.audioDoneAt ? fmtShortWithYear(item.audioDoneAt) : '—'}</strong>.
        </p>
      </>
    );
  }

  if (state.kind === 'itemDue') {
    const { item } = state;
    const lateDays = item.dueDate && item.isOverdue ? Math.max(1, diffDays(item.dueDate, todayStr)) : 0;
    return (
      <>
        <p className="text-xs font-semibold text-slate-900">
          {item.hasOwnDueDate ? 'Item Deadline (Custom)' : 'Item Deadline (Project Due Date)'}
        </p>
        <p className="mt-1 text-xs text-slate-700">{item.title}</p>
        <p className={cn('mt-1 text-xs', item.isOverdue ? 'font-semibold text-rose-700' : 'text-slate-500')}>
          Due {item.dueDate ? fmtShortWithYear(item.dueDate) : '—'}
          {lateDays > 0 ? ` · ${lateDays}d past due` : ` · Status: ${item.status}`}
        </p>
      </>
    );
  }

  // Segment inspector
  const { project, item, segment } = state;
  const meta = STAGE_META[segment.stage];
  const segDays = Math.max(1, diffDays(segment.start, segment.end));
  const firstStart = item.segments[0]?.start ?? segment.start;
  const lastEnd = item.segments[item.segments.length - 1]?.end ?? segment.end;
  const totalDays = Math.max(1, diffDays(firstStart, lastEnd));
  const sharePct = Math.round((segDays / totalDays) * 100);

  const totalsByStage: Partial<Record<TimelineStageKey, number>> = {};
  for (const s of item.segments) {
    const d = Math.max(1, diffDays(s.start, s.end));
    totalsByStage[s.stage] = (totalsByStage[s.stage] ?? 0) + d;
  }

  return (
    <>
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="truncate text-[11px] font-medium text-slate-500">{project.name}</p>
          <p className="mt-0.5 text-[13px] font-semibold leading-snug text-slate-900">{item.title}</p>
        </div>
        <span className={cn('shrink-0 rounded-full border px-2 py-0.5 text-[10px] font-semibold', meta.pillClass)}>
          {meta.label}
        </span>
      </div>

      <p className="mt-1.5 text-[11px] leading-snug text-slate-500">{meta.desc}</p>

      <div className="mt-2.5 rounded-lg border border-slate-200/80 bg-slate-50 px-2.5 py-2 text-xs">
        <div className="flex items-center justify-between">
          <span className="font-semibold text-slate-800">
            {fmtShort(segment.start)} &rarr; {fmtShort(segment.end)}
          </span>
          <span className="font-semibold tabular-nums text-slate-900">
            {segDays}d <span className="font-normal text-slate-500">({sharePct}%)</span>
          </span>
        </div>
        <div className="mt-1 flex items-center justify-between text-[11px] text-slate-500">
          <span className="truncate">
            Owner: <strong className="text-slate-700">{item.ownerName ?? 'Project team'}</strong>
          </span>
          <span className="shrink-0">
            Due: <strong className="text-slate-700">{item.dueDate ? fmtShort(item.dueDate) : '—'}</strong>
          </span>
        </div>
        {item.audioDoneAt && (
          <p className="mt-1 text-[11px] font-medium text-violet-700">
            ♪ Audio completed {fmtShort(item.audioDoneAt)}
          </p>
        )}
      </div>

      <div className="mt-2.5">
        <div className="mb-1 flex items-center justify-between text-[11px] text-slate-500">
          <span>Lifecycle breakdown</span>
          <span className="font-semibold tabular-nums text-slate-700">{totalDays}d total</span>
        </div>
        <div className="flex h-2 w-full overflow-hidden rounded-full border border-slate-200/80">
          {item.segments.map((s, i) => {
            const d = Math.max(1, diffDays(s.start, s.end));
            return (
              <div
                key={`${s.stage}-${i}`}
                style={{
                  width: `${(d / totalDays) * 100}%`,
                  background: s.stage === 'overdue' ? undefined : STAGE_META[s.stage].dot,
                }}
                className={s.stage === 'overdue' ? 'overdue-hatch-soft' : undefined}
              />
            );
          })}
        </div>
        <div className="mt-1.5 flex flex-wrap gap-x-2.5 gap-y-1 text-[10.5px] text-slate-600">
          {(Object.entries(totalsByStage) as [TimelineStageKey, number][]).map(([k, d]) => (
            <span key={k} className="inline-flex items-center gap-1 tabular-nums">
              <span className="h-2 w-2 rounded-full" style={{ background: STAGE_META[k].dot }} />
              {STAGE_META[k].short} <strong>{d}d</strong>
            </span>
          ))}
        </div>
      </div>

      {segment.approximate && (
        <p className="mt-2 border-t border-slate-100 pt-1.5 text-[10.5px] text-slate-400">
          Reconstructed from existing item timestamps. Future status changes record exact dates once{' '}
          <code>item_status_history</code> is enabled.
        </p>
      )}
    </>
  );
}
