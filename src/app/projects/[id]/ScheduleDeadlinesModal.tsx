'use client';

import { useMemo, useState, useTransition } from 'react';
import {
  ArrowRight,
  Calendar,
  CalendarClock,
  FastForward,
  ListChecks,
  RotateCcw,
} from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { StatusBadge } from '@/components/insight/StatusBadge';
import { deadlineFor, formatDateShort, toDateInput } from '@/lib/dates';
import { type Video } from '@/lib/types';
import { cn } from '@/lib/utils';
import { batchUpdateVideoDueDates } from './actions';

type Mode = 'stagger' | 'shift' | 'table';

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  projectId: number;
  projectDueDate?: string | null;
  videos: Video[];
};

function addDaysToIso(dateStr: string, days: number): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  const yy = dt.getUTCFullYear();
  const mm = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(dt.getUTCDate()).padStart(2, '0');
  return `${yy}-${mm}-${dd}`;
}

function todayIso(): string {
  const now = new Date();
  const yy = now.getFullYear();
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const dd = String(now.getDate()).padStart(2, '0');
  return `${yy}-${mm}-${dd}`;
}

const MODE_TABS: {
  id: Mode;
  label: string;
  helper: string;
  icon: typeof Calendar;
}[] = [
  {
    id: 'stagger',
    label: 'Auto-Schedule',
    helper: 'Pick a start date and space videos out evenly (for example, one video every 7 days).',
    icon: Calendar,
  },
  {
    id: 'shift',
    label: 'Move All Dates',
    helper: 'Push unfinished video deadlines later or pull them earlier by a set number of days.',
    icon: FastForward,
  },
  {
    id: 'table',
    label: 'Edit Manually',
    helper: 'Set or clear a custom deadline for each video in one list.',
    icon: ListChecks,
  },
];

export default function ScheduleDeadlinesModal({
  open,
  onOpenChange,
  projectId,
  projectDueDate,
  videos,
}: Props) {
  const [mode, setMode] = useState<Mode>('stagger');
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  // Auto-Schedule state
  const [startDate, setStartDate] = useState<string>(
    () => toDateInput(projectDueDate) || todayIso(),
  );
  const [gapDays, setGapDays] = useState<number>(7);
  const [onlyUnfinished, setOnlyUnfinished] = useState<boolean>(true);

  // Move All Dates state
  const [shiftDays, setShiftDays] = useState<number>(7);
  const [shiftOnlyCustom, setShiftOnlyCustom] = useState<boolean>(false);

  // Manual Table state (videoId -> 'YYYY-MM-DD' or '' to use project deadline)
  const [draftDates, setDraftDates] = useState<Record<number, string>>(() =>
    Object.fromEntries(videos.map(v => [v.id, toDateInput(v.due_date)])),
  );

  const handleOpenChange = (next: boolean) => {
    if (next) {
      setError(null);
      setDraftDates(Object.fromEntries(videos.map(v => [v.id, toDateInput(v.due_date)])));
    }
    onOpenChange(next);
  };

  const activeTab = MODE_TABS.find(t => t.id === mode) ?? MODE_TABS[0];

  const plannedUpdates = useMemo(() => {
    if (mode === 'stagger') {
      if (!startDate) return [];
      const targets = onlyUnfinished
        ? videos.filter(v => v.status !== 'Done' && v.status !== 'Review')
        : videos;
      const step = Math.max(1, Number.isFinite(gapDays) ? gapDays : 7);
      return targets.map((v, idx) => ({
        video: v,
        nextDate: addDaysToIso(startDate, idx * step),
      }));
    }

    if (mode === 'shift') {
      if (!Number.isFinite(shiftDays) || shiftDays === 0) return [];
      return videos
        .filter(v => v.status !== 'Done' && v.status !== 'Review')
        .filter(v => (shiftOnlyCustom ? Boolean(v.due_date) : true))
        .map(v => {
          const base = toDateInput(deadlineFor(v, { due_date: projectDueDate }));
          if (!base) return null;
          return { video: v, nextDate: addDaysToIso(base, shiftDays) };
        })
        .filter((x): x is { video: Video; nextDate: string } => x !== null);
    }

    return videos
      .filter(v => (draftDates[v.id] ?? '') !== toDateInput(v.due_date))
      .map(v => ({
        video: v,
        nextDate: draftDates[v.id]?.trim() ? draftDates[v.id].trim() : null,
      }));
  }, [
    mode,
    startDate,
    gapDays,
    onlyUnfinished,
    shiftDays,
    shiftOnlyCustom,
    draftDates,
    videos,
    projectDueDate,
  ]);

  const handleApply = () => {
    setError(null);
    if (plannedUpdates.length === 0) {
      onOpenChange(false);
      return;
    }

    startTransition(async () => {
      const res = await batchUpdateVideoDueDates(
        projectId,
        plannedUpdates.map(item => ({
          videoId: item.video.id,
          dueDate: item.nextDate,
        })),
      );
      if ('error' in res) {
        setError(res.error);
      } else {
        onOpenChange(false);
      }
    });
  };

  const handleResetAllInTable = () => {
    setDraftDates(Object.fromEntries(videos.map(v => [v.id, ''])));
  };

  const projectDateText = projectDueDate ? formatDateShort(projectDueDate) : 'Not set';

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="flex max-h-[88vh] max-w-2xl flex-col overflow-hidden p-0">
        {/* Header */}
        <DialogHeader className="border-b border-slate-200 px-6 py-4">
          <DialogTitle className="flex items-center gap-2 text-lg font-semibold text-slate-900">
            <CalendarClock className="h-5 w-5 text-[color:var(--brand)]" />
            Set Video Deadlines
          </DialogTitle>
          <DialogDescription className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-slate-600">
            <span>Give each video its own due date, or update multiple videos at once.</span>
            <span className="inline-flex items-center rounded-full border border-slate-200 bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-700">
              Project deadline: {projectDateText}
            </span>
          </DialogDescription>
        </DialogHeader>

        {/* Mode selector (3 equal tabs + clear 1-line guide) */}
        <div className="space-y-2.5 border-b border-slate-200 bg-slate-50/80 px-6 py-3">
          <div className="grid grid-cols-3 gap-1.5 rounded-xl border border-slate-200 bg-white p-1">
            {MODE_TABS.map(tab => {
              const Icon = tab.icon;
              const active = mode === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setMode(tab.id)}
                  className={cn(
                    'flex items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold transition-all',
                    active
                      ? 'bg-[var(--brand)] text-white shadow-xs'
                      : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900',
                  )}
                >
                  <Icon className="h-3.5 w-3.5 shrink-0" />
                  <span className="truncate">{tab.label}</span>
                </button>
              );
            })}
          </div>
          <p className="text-xs text-slate-600">{activeTab.helper}</p>
        </div>

        {/* Body */}
        <div className="flex-1 space-y-5 overflow-y-auto px-6 py-5">
          {error && (
            <div className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700">
              {error}
            </div>
          )}

          {mode === 'stagger' && (
            <div className="space-y-5">
              {/* Settings card with 2 clean rows */}
              <div className="space-y-4 rounded-xl border border-slate-200 bg-slate-50/70 p-4">
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  {/* Step 1: Start date */}
                  <div className="space-y-1.5">
                    <label className="block text-xs font-semibold text-slate-800">
                      1. Start date (first video)
                    </label>
                    <input
                      type="date"
                      value={startDate}
                      onChange={e => setStartDate(e.target.value)}
                      className="h-9 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-[var(--brand)] focus:outline-none"
                    />
                  </div>

                  {/* Step 2: Gap between videos */}
                  <div className="space-y-1.5">
                    <label className="block text-xs font-semibold text-slate-800">
                      2. Space between videos
                    </label>
                    <div className="flex items-center gap-2">
                      <div className="relative flex items-center">
                        <input
                          type="number"
                          min={1}
                          max={90}
                          value={gapDays}
                          onChange={e => setGapDays(Math.max(1, Number(e.target.value) || 1))}
                          className="h-9 w-24 rounded-lg border border-slate-300 bg-white pl-3 pr-11 text-sm tabular-nums text-slate-900 focus:border-[var(--brand)] focus:outline-none"
                        />
                        <span className="pointer-events-none absolute right-3 text-xs text-slate-400">
                          days
                        </span>
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {[
                          { days: 7, label: 'Weekly' },
                          { days: 14, label: '2 weeks' },
                        ].map(preset => (
                          <button
                            key={preset.days}
                            type="button"
                            onClick={() => setGapDays(preset.days)}
                            className={cn(
                              'h-9 whitespace-nowrap rounded-lg border px-3 text-xs font-semibold transition-colors',
                              gapDays === preset.days
                                ? 'border-[var(--brand)] bg-[var(--brand-soft)] text-[color:var(--brand-ink)]'
                                : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-100',
                            )}
                          >
                            {preset.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>

                {/* Step 3: Which videos to include */}
                <div className="border-t border-slate-200/80 pt-3">
                  <label className="flex cursor-pointer items-start gap-2.5">
                    <input
                      type="checkbox"
                      checked={onlyUnfinished}
                      onChange={e => setOnlyUnfinished(e.target.checked)}
                      className="mt-0.5 h-4 w-4 rounded border-slate-300"
                    />
                    <span className="text-xs leading-relaxed">
                      <span className="block font-semibold text-slate-800">
                        Only update unfinished videos
                      </span>
                      <span className="text-slate-500">
                        Skip videos that are already Done or waiting for lecturer review.
                      </span>
                    </span>
                  </label>
                </div>
              </div>

              {/* Preview */}
              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold uppercase tracking-wide text-slate-500">
                    New schedule preview
                  </span>
                  <span className="font-medium text-slate-500">
                    {plannedUpdates.length} {plannedUpdates.length === 1 ? 'video' : 'videos'} will be updated
                  </span>
                </div>

                {plannedUpdates.length === 0 ? (
                  <p className="rounded-xl border border-dashed border-slate-200 p-5 text-center text-xs text-slate-500">
                    No unfinished videos to schedule. Uncheck &ldquo;Only update unfinished videos&rdquo; above to include all videos.
                  </p>
                ) : (
                  <div className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-white">
                    {plannedUpdates.map(({ video, nextDate }, idx) => (
                      <div
                        key={video.id}
                        className="flex items-center justify-between gap-3 px-4 py-2.5 text-xs"
                      >
                        <div className="flex min-w-0 items-center gap-2">
                          <span className="font-mono text-[11px] text-slate-400">
                            {String(idx + 1).padStart(2, '0')}
                          </span>
                          <span className="truncate font-medium text-slate-900">{video.title}</span>
                          <StatusBadge status={video.status} />
                        </div>
                        <div className="flex shrink-0 items-center gap-2 tabular-nums">
                          <span className="text-slate-400">
                            {video.due_date ? formatDateShort(video.due_date) : 'Project date'}
                          </span>
                          <ArrowRight className="h-3 w-3 text-slate-400" />
                          <span className="rounded-md bg-[var(--brand-soft)] px-2 py-0.5 font-semibold text-[color:var(--brand-ink)]">
                            {nextDate ? formatDateShort(nextDate) : '—'}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {mode === 'shift' && (
            <div className="space-y-5">
              <div className="space-y-4 rounded-xl border border-slate-200 bg-slate-50/70 p-4">
                <div className="space-y-1.5">
                  <label className="block text-xs font-semibold text-slate-800">
                    Move deadlines by
                  </label>
                  <div className="flex flex-wrap items-center gap-2">
                    <div className="relative flex items-center">
                      <input
                        type="number"
                        value={shiftDays}
                        onChange={e => setShiftDays(Number(e.target.value) || 0)}
                        className="h-9 w-24 rounded-lg border border-slate-300 bg-white pl-3 pr-11 text-sm tabular-nums text-slate-900 focus:border-[var(--brand)] focus:outline-none"
                      />
                      <span className="pointer-events-none absolute right-3 text-xs text-slate-400">
                        days
                      </span>
                    </div>
                    {[
                      { days: -7, label: '7 days earlier' },
                      { days: 3, label: '+3 days later' },
                      { days: 7, label: '+1 week later' },
                      { days: 14, label: '+2 weeks later' },
                    ].map(preset => (
                      <button
                        key={preset.days}
                        type="button"
                        onClick={() => setShiftDays(preset.days)}
                        className={cn(
                          'h-9 whitespace-nowrap rounded-lg border px-2.5 text-xs font-semibold transition-colors',
                          shiftDays === preset.days
                            ? 'border-[var(--brand)] bg-[var(--brand-soft)] text-[color:var(--brand-ink)]'
                            : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-100',
                        )}
                      >
                        {preset.label}
                      </button>
                    ))}
                  </div>
                  {shiftDays !== 0 && (
                    <p className="text-[11px] font-medium text-slate-500">
                      {shiftDays > 0
                        ? `Moves each deadline ${shiftDays} ${shiftDays === 1 ? 'day' : 'days'} later.`
                        : `Moves each deadline ${Math.abs(shiftDays)} ${Math.abs(shiftDays) === 1 ? 'day' : 'days'} earlier.`}
                    </p>
                  )}
                </div>

                <div className="border-t border-slate-200/80 pt-3">
                  <label className="flex cursor-pointer items-start gap-2.5">
                    <input
                      type="checkbox"
                      checked={shiftOnlyCustom}
                      onChange={e => setShiftOnlyCustom(e.target.checked)}
                      className="mt-0.5 h-4 w-4 rounded border-slate-300"
                    />
                    <span className="text-xs leading-relaxed">
                      <span className="block font-semibold text-slate-800">
                        Only videos that already have a custom date
                      </span>
                      <span className="text-slate-500">
                        Videos that are Done or waiting for lecturer review are never changed.
                      </span>
                    </span>
                  </label>
                </div>
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold uppercase tracking-wide text-slate-500">
                    New dates preview
                  </span>
                  <span className="font-medium text-slate-500">
                    {plannedUpdates.length} {plannedUpdates.length === 1 ? 'video' : 'videos'} will be updated
                  </span>
                </div>

                {plannedUpdates.length === 0 ? (
                  <p className="rounded-xl border border-dashed border-slate-200 p-5 text-center text-xs text-slate-500">
                    No unfinished videos with a starting deadline to move.
                  </p>
                ) : (
                  <div className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-white">
                    {plannedUpdates.map(({ video, nextDate }) => {
                      const currentEff = deadlineFor(video, { due_date: projectDueDate });
                      return (
                        <div
                          key={video.id}
                          className="flex items-center justify-between gap-3 px-4 py-2.5 text-xs"
                        >
                          <div className="flex min-w-0 items-center gap-2">
                            <span className="truncate font-medium text-slate-900">{video.title}</span>
                            <StatusBadge status={video.status} />
                          </div>
                          <div className="flex shrink-0 items-center gap-2 tabular-nums">
                            <span className="text-slate-400">
                              {currentEff ? formatDateShort(currentEff) : '—'}
                            </span>
                            <ArrowRight className="h-3 w-3 text-slate-400" />
                            <span className="rounded-md bg-[var(--brand-soft)] px-2 py-0.5 font-semibold text-[color:var(--brand-ink)]">
                              {nextDate ? formatDateShort(nextDate) : '—'}
                            </span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          )}

          {mode === 'table' && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 text-xs">
                <p className="text-slate-600">
                  Leave a box empty to follow the project deadline ({projectDateText}).
                </p>
                <button
                  type="button"
                  onClick={handleResetAllInTable}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900"
                >
                  <RotateCcw className="h-3 w-3" />
                  Use project date for all
                </button>
              </div>
              <div className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-white">
                {videos.map((video, idx) => {
                  const val = draftDates[video.id] ?? '';
                  const changed = val !== toDateInput(video.due_date);
                  return (
                    <div
                      key={video.id}
                      className={cn(
                        'flex items-center justify-between gap-3 px-4 py-2.5 text-xs',
                        changed && 'bg-[var(--brand-soft)]/50',
                      )}
                    >
                      <div className="flex min-w-0 items-center gap-2">
                        <span className="font-mono text-[11px] text-slate-400">
                          {String(idx + 1).padStart(2, '0')}
                        </span>
                        <span className="truncate font-medium text-slate-900">{video.title}</span>
                        <StatusBadge status={video.status} />
                      </div>
                      <div className="flex shrink-0 items-center gap-2">
                        <input
                          type="date"
                          value={val}
                          onChange={e =>
                            setDraftDates(prev => ({ ...prev, [video.id]: e.target.value }))
                          }
                          className="h-8 rounded-lg border border-slate-300 bg-white px-2.5 text-xs tabular-nums text-slate-800 focus:border-[var(--brand)] focus:outline-none"
                        />
                        {val ? (
                          <button
                            type="button"
                            onClick={() => setDraftDates(prev => ({ ...prev, [video.id]: '' }))}
                            title="Use project deadline instead"
                            className="rounded-md p-1.5 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700"
                          >
                            <RotateCcw className="h-3.5 w-3.5" />
                          </button>
                        ) : (
                          <span className="w-7 text-center text-[10px] text-slate-400">proj</span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <DialogFooter className="border-t border-slate-200 bg-slate-50/70 px-6 py-3.5">
          <Button variant="ghost" onClick={() => onOpenChange(false)} disabled={isPending}>
            Cancel
          </Button>
          <Button
            onClick={handleApply}
            disabled={isPending || plannedUpdates.length === 0}
            className="bg-[var(--brand)] text-white hover:bg-[var(--brand-hover)]"
          >
            {isPending
              ? 'Saving…'
              : mode === 'table'
                ? `Save ${plannedUpdates.length} ${plannedUpdates.length === 1 ? 'change' : 'changes'}`
                : `Update ${plannedUpdates.length} ${plannedUpdates.length === 1 ? 'video' : 'videos'}`}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
