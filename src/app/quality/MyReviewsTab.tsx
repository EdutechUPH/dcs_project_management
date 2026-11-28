'use client';

import React, { useCallback, useEffect, useMemo, useState, useTransition } from 'react';
import {
  AlertCircle,
  BookOpen,
  CheckCircle2,
  Clock,
  ExternalLink,
  Film,
  Lock,
  Play,
  Save,
} from 'lucide-react';
import { toast } from 'sonner';
import ConfirmationModal from '@/components/ConfirmationModal';
import {
  PEER_REVIEW_CRITERIA,
  SCORE_SCALE_LABELS,
  formatVideoDuration,
  rowOverallScore,
  type BlindPeerReviewTask,
  type PeerReviewCycle,
  type PeerReviewScoreKey,
} from '@/lib/peer-review';
import { formatDate } from '@/lib/dates';
import { cn } from '@/lib/utils';
import { submitPeerReview } from './actions';
import { QualityGuidelinesQuickReference } from './QualityGuidelines';

interface MyReviewsTabProps {
  cycles: PeerReviewCycle[];
  tasks: BlindPeerReviewTask[];
  isAdmin: boolean;
  onOpenManageCycles?: () => void;
  onDirtyCountChange?: (dirtyCount: number) => void;
}

export function MyReviewsTab({
  cycles,
  tasks,
  isAdmin,
  onOpenManageCycles,
  onDirtyCountChange,
}: MyReviewsTabProps) {
  // Show Open cycles first, then Closed cycles where this user had tasks
  const visibleCycles = useMemo(() => {
    const myCycleIds = new Set(tasks.map((t) => t.cycle_id));
    return cycles.filter(
      (c) => c.status === 'Open' || (c.status === 'Closed' && myCycleIds.has(c.id)),
    );
  }, [cycles, tasks]);

  const defaultCycleId = useMemo(() => {
    const open = visibleCycles.find((c) => c.status === 'Open');
    return open?.id ?? visibleCycles[0]?.id ?? null;
  }, [visibleCycles]);

  const [selectedCycleId, setSelectedCycleId] = useState<number | null>(defaultCycleId);
  const [pendingCycleId, setPendingCycleId] = useState<number | null>(null);
  const [showGuidelines, setShowGuidelines] = useState(false);
  const [dirtyTaskIds, setDirtyTaskIds] = useState<Set<number>>(() => new Set());
  const [submittedTaskIds, setSubmittedTaskIds] = useState<Set<number>>(
    () => new Set(tasks.filter((t) => t.status === 'Submitted').map((t) => t.id)),
  );

  const activeCycle =
    visibleCycles.find((c) => c.id === selectedCycleId) ?? visibleCycles[0] ?? null;

  const cycleTasks = useMemo(
    () => (activeCycle ? tasks.filter((t) => t.cycle_id === activeCycle.id) : []),
    [tasks, activeCycle],
  );

  const handleTaskDirtyChange = useCallback((taskId: number, isDirty: boolean) => {
    setDirtyTaskIds((prev) => {
      const has = prev.has(taskId);
      if (has === isDirty) return prev;
      const next = new Set(prev);
      if (isDirty) next.add(taskId);
      else next.delete(taskId);
      return next;
    });
  }, []);

  const handleTaskSubmitted = useCallback((taskId: number) => {
    setSubmittedTaskIds((prev) => {
      if (prev.has(taskId)) return prev;
      const next = new Set(prev);
      next.add(taskId);
      return next;
    });
  }, []);

  useEffect(() => {
    onDirtyCountChange?.(dirtyTaskIds.size);
  }, [dirtyTaskIds.size, onDirtyCountChange]);

  // Clear parent dirty state if this tab unmounts (e.g., user confirmed discarding changes)
  useEffect(() => {
    return () => {
      onDirtyCountChange?.(0);
    };
  }, [onDirtyCountChange]);

  const submittedCount = cycleTasks.filter((t) => submittedTaskIds.has(t.id)).length;
  const totalCount = cycleTasks.length;

  const requestCycleSwitch = (nextId: number) => {
    if (dirtyTaskIds.size > 0) {
      setPendingCycleId(nextId);
      return;
    }
    setSelectedCycleId(nextId);
  };

  if (!activeCycle) {
    return (
      <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center shadow-xs">
        <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-xl bg-slate-100 text-slate-500">
          <Film className="h-5 w-5" />
        </div>
        <h2 className="font-display mt-4 text-base font-bold text-slate-900">
          No active peer review cycle right now
        </h2>
        <p className="mx-auto mt-1.5 max-w-md text-[13.5px] leading-relaxed text-slate-500">
          When an Admin opens a semester peer review cycle, your randomized videos to evaluate will
          appear right here.
        </p>
        {isAdmin && onOpenManageCycles && (
          <button
            type="button"
            onClick={onOpenManageCycles}
            className="mt-5 inline-flex cursor-pointer items-center gap-2 rounded-lg bg-[var(--brand)] px-4 py-2 text-[13px] font-semibold text-white transition-colors duration-150 hover:bg-[var(--brand-hover)]"
          >
            Create a review cycle
          </button>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Cycle summary & controls bar */}
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
        <div className="flex flex-col gap-4 p-5 lg:flex-row lg:items-center lg:justify-between">
          <div className="min-w-0 space-y-1.5">
            <div className="flex flex-wrap items-center gap-2.5">
              {visibleCycles.length > 1 ? (
                <select
                  aria-label="Select peer review cycle"
                  value={activeCycle.id}
                  onChange={(e) => requestCycleSwitch(Number(e.target.value))}
                  className="font-display rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-[15px] font-bold text-slate-900 focus:border-[var(--brand)] focus:outline-none"
                >
                  {visibleCycles.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} ({c.status})
                    </option>
                  ))}
                </select>
              ) : (
                <h2 className="font-display text-[17px] font-bold tracking-tight text-slate-900">
                  {activeCycle.name}
                </h2>
              )}

              <span
                className={cn(
                  'inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-semibold',
                  activeCycle.status === 'Open'
                    ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                    : 'border-slate-200 bg-slate-100 text-slate-600',
                )}
              >
                <span
                  className={cn(
                    'h-1.5 w-1.5 rounded-full',
                    activeCycle.status === 'Open' ? 'bg-emerald-500' : 'bg-slate-400',
                  )}
                />
                {activeCycle.status === 'Open' ? 'Open for reviews' : 'Closed'}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[13px] text-slate-500">
              <span className="whitespace-nowrap">
                Sampled {formatDate(activeCycle.period_start)} – {formatDate(activeCycle.period_end)}
              </span>
              {activeCycle.due_date && (
                <>
                  <span className="text-slate-300">·</span>
                  <span className="whitespace-nowrap font-medium text-slate-700">
                    Due {formatDate(activeCycle.due_date)}
                  </span>
                </>
              )}
            </div>
            {activeCycle.notes && (
              <p className="pt-0.5 text-[13px] text-slate-600">{activeCycle.notes}</p>
            )}
          </div>

          <div className="flex shrink-0 flex-wrap items-center gap-3">
            {totalCount > 0 && (
              <div className="flex items-center gap-3 rounded-xl border border-slate-200/90 bg-slate-50/80 px-3.5 py-2">
                <div className="flex items-center gap-1.5 whitespace-nowrap text-[13px] font-semibold text-slate-800 tabular-nums">
                  {submittedCount === totalCount ? (
                    <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                  ) : (
                    <Clock className="h-4 w-4 text-amber-600" />
                  )}
                  <span>
                    {submittedCount} of {totalCount} submitted
                  </span>
                </div>
                <div className="hidden h-1.5 w-16 overflow-hidden rounded-full bg-slate-200 sm:block">
                  <div
                    className={cn(
                      'h-full rounded-full transition-[width] duration-200',
                      submittedCount === totalCount ? 'bg-emerald-500' : 'bg-[var(--brand)]',
                    )}
                    style={{ width: `${(submittedCount / totalCount) * 100}%` }}
                  />
                </div>
              </div>
            )}

            <button
              type="button"
              onClick={() => setShowGuidelines((prev) => !prev)}
              className={cn(
                'inline-flex shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-xl border px-3.5 py-2 text-[13px] font-semibold transition-colors duration-150',
                showGuidelines
                  ? 'border-blue-200 bg-blue-50 text-[var(--brand)]'
                  : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50',
              )}
            >
              <BookOpen className="h-4 w-4" />
              <span>{showGuidelines ? 'Hide guidelines' : 'Quality guidelines'}</span>
            </button>
          </div>
        </div>
      </div>

      {/* Collapsible quick-reference guidelines */}
      {showGuidelines && <QualityGuidelinesQuickReference />}

      {/* Assigned video cards */}
      {cycleTasks.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-xs">
          <p className="text-sm font-semibold text-slate-800">
            No videos were assigned to you in this cycle
          </p>
          <p className="mt-1 text-[13px] text-slate-500">
            You were not included in the reviewer list for {activeCycle.name}. If you think you
            should be participating, let an Admin know.
          </p>
        </div>
      ) : (
        <div className="space-y-5">
          {cycleTasks.map((task, idx) => (
            <BlindReviewCard
              key={task.id}
              index={idx + 1}
              task={task}
              isReadOnly={activeCycle.status !== 'Open'}
              onDirtyChange={handleTaskDirtyChange}
              onSubmitted={handleTaskSubmitted}
            />
          ))}
        </div>
      )}

      {pendingCycleId != null && (
        <ConfirmationModal
          isOpen
          onClose={() => setPendingCycleId(null)}
          onConfirm={() => {
            setDirtyTaskIds(new Set());
            setSelectedCycleId(pendingCycleId);
            setPendingCycleId(null);
          }}
          title="Unsaved rating changes"
          description={
            <>
              You have unsubmitted changes on{' '}
              <strong className="font-semibold text-gray-800">
                {dirtyTaskIds.size} {dirtyTaskIds.size === 1 ? 'video' : 'videos'}
              </strong>
              . Switching review cycles now will discard those edits.
            </>
          }
          cancelText="Stay & submit"
          confirmText="Discard & switch"
          variant="warning"
        />
      )}
    </div>
  );
}

function BlindReviewCard({
  index,
  task,
  isReadOnly,
  onDirtyChange,
  onSubmitted,
}: {
  index: number;
  task: BlindPeerReviewTask;
  isReadOnly: boolean;
  onDirtyChange: (taskId: number, isDirty: boolean) => void;
  onSubmitted: (taskId: number) => void;
}) {
  const initialScores: Record<PeerReviewScoreKey, number | null> = {
    score_lighting: task.score_lighting,
    score_framing: task.score_framing,
    score_typography_layout: task.score_typography_layout,
    score_sound: task.score_sound,
    score_additional_values: task.score_additional_values,
  };

  const [scores, setScores] = useState<Record<PeerReviewScoreKey, number | null>>(initialScores);
  const [notes, setNotes] = useState<string>(task.notes ?? '');
  const [savedSnapshot, setSavedSnapshot] = useState<{
    scores: Record<PeerReviewScoreKey, number | null>;
    notes: string;
  }>({
    scores: initialScores,
    notes: (task.notes ?? '').trim(),
  });
  const [savedStatus, setSavedStatus] = useState<'Pending' | 'Submitted'>(task.status);
  const [isPending, startTransition] = useTransition();

  const duration = formatVideoDuration(task.duration_minutes, task.duration_seconds);
  const allRated = PEER_REVIEW_CRITERIA.every((c) => scores[c.key] != null);
  const anyScorePicked = PEER_REVIEW_CRITERIA.some((c) => scores[c.key] != null);
  const liveOverall = rowOverallScore(scores);

  const hasChangesFromSaved =
    PEER_REVIEW_CRITERIA.some((c) => scores[c.key] !== savedSnapshot.scores[c.key]) ||
    notes.trim() !== savedSnapshot.notes;

  const isDirty =
    !isReadOnly &&
    (savedStatus === 'Submitted'
      ? hasChangesFromSaved
      : anyScorePicked || notes.trim().length > 0);

  const isSubmittedClean = savedStatus === 'Submitted' && !hasChangesFromSaved;

  useEffect(() => {
    onDirtyChange(task.id, isDirty);
  }, [task.id, isDirty, onDirtyChange]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!allRated || isSubmittedClean) {
      if (!allRated) toast.error('Please rate all 5 criteria before submitting.');
      return;
    }

    startTransition(async () => {
      const res = await submitPeerReview({
        assignmentId: task.id,
        score_lighting: scores.score_lighting!,
        score_framing: scores.score_framing!,
        score_typography_layout: scores.score_typography_layout!,
        score_sound: scores.score_sound!,
        score_additional_values: scores.score_additional_values!,
        notes,
      });

      if (!res.ok) {
        toast.error(res.error);
        return;
      }

      setSavedSnapshot({ scores: { ...scores }, notes: notes.trim() });
      setSavedStatus('Submitted');
      onSubmitted(task.id);
      toast.success(`Rating submitted for Video #${index}`);
    });
  };

  return (
    <form
      onSubmit={handleSubmit}
      className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs"
    >
      {/* Card Header */}
      <div className="flex flex-col gap-3 border-b border-slate-100 bg-slate-50/60 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0 space-y-0.5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-semibold text-slate-500 tabular-nums">
              Video {index}
            </span>
            <span className="text-slate-300">·</span>
            {savedStatus === 'Submitted' ? (
              <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700">
                <CheckCircle2 className="h-3.5 w-3.5" />
                Submitted
                {liveOverall != null && (
                  <span className="ml-0.5 text-slate-500 tabular-nums">
                    ({liveOverall.toFixed(1)} / 5)
                  </span>
                )}
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 text-xs font-semibold text-amber-700">
                <Clock className="h-3.5 w-3.5" />
                Needs review
              </span>
            )}
          </div>

          <h3 className="font-display truncate text-[16px] font-bold text-slate-900">
            {task.video_title}
          </h3>
          <p className="truncate text-[13px] text-slate-500">
            {task.course_name}
            {duration ? ` · ${duration}` : ''}
          </p>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          {task.video_link ? (
            <a
              href={task.video_link}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 rounded-xl bg-[var(--brand)] px-4 py-2.5 text-[13.5px] font-semibold text-white shadow-sm transition-colors duration-150 hover:bg-[var(--brand-hover)] focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-400"
            >
              <Play className="h-4 w-4 fill-current" />
              <span>Watch video</span>
              <ExternalLink className="h-3.5 w-3.5 opacity-80" />
            </a>
          ) : (
            <span className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-1.5 text-xs font-medium text-amber-700">
              No video link attached
            </span>
          )}
        </div>
      </div>

      {/* 5 Criteria Rating Rows */}
      <div className="divide-y divide-slate-100 px-5">
        {PEER_REVIEW_CRITERIA.map((criterion) => {
          const val = scores[criterion.key];
          return (
            <div
              key={criterion.key}
              className="flex flex-col gap-3 py-4 md:flex-row md:items-center md:justify-between"
            >
              <div className="min-w-0 max-w-xl">
                <p className="text-[14px] font-semibold text-slate-900">{criterion.label}</p>
                <p className="mt-0.5 text-[13px] text-slate-500">{criterion.guidance}</p>
              </div>

              <div className="flex shrink-0 items-center gap-3">
                <div
                  role="radiogroup"
                  aria-label={criterion.label}
                  className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5"
                >
                  {[1, 2, 3, 4, 5].map((num) => {
                    const active = val === num;
                    return (
                      <button
                        key={num}
                        type="button"
                        role="radio"
                        aria-checked={active}
                        disabled={isReadOnly || isPending}
                        onClick={() =>
                          setScores((prev) => ({
                            ...prev,
                            [criterion.key]: num,
                          }))
                        }
                        title={`${num} — ${SCORE_SCALE_LABELS[num]}`}
                        className={cn(
                          'flex h-9 w-10 cursor-pointer items-center justify-center rounded-md text-[13.5px] font-semibold tabular-nums transition-colors duration-150 disabled:cursor-not-allowed',
                          active
                            ? 'bg-[var(--brand)] text-white shadow-2xs'
                            : 'text-slate-600 hover:bg-white hover:text-slate-900',
                        )}
                      >
                        {num}
                      </button>
                    );
                  })}
                </div>
                <span className="hidden w-28 text-xs font-medium text-slate-500 sm:inline">
                  {val ? SCORE_SCALE_LABELS[val] : 'Select 1–5'}
                </span>
              </div>
            </div>
          );
        })}
      </div>

      {/* Optional Note + Submit Footer */}
      <div className="border-t border-slate-100 bg-slate-50/40 px-5 py-4">
        <label
          htmlFor={`notes-${task.id}`}
          className="block text-[13px] font-medium text-slate-700"
        >
          Constructive note or suggestion{' '}
          <span className="font-normal text-slate-400">(optional, shared anonymously)</span>
        </label>
        <textarea
          id={`notes-${task.id}`}
          rows={2}
          disabled={isReadOnly || isPending}
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          placeholder="e.g. Clean lighting and crisp audio; lower-third text at 02:15 could be slightly larger."
          className="mt-1.5 w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-[13.5px] text-slate-800 placeholder:text-slate-400 focus:border-[var(--brand)] focus:outline-none disabled:bg-slate-100 disabled:text-slate-500"
        />

        <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
          {isReadOnly ? (
            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500">
              <Lock className="h-3.5 w-3.5" />
              This cycle is closed. Ratings are locked.
            </span>
          ) : savedStatus === 'Submitted' && hasChangesFromSaved ? (
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-700">
              <AlertCircle className="h-3.5 w-3.5 shrink-0" />
              Unsaved changes — click Submit to save your updated rating.
            </span>
          ) : (
            <span className="text-xs text-slate-500">
              {allRated && liveOverall != null
                ? `Overall average: ${liveOverall.toFixed(1)} / 5`
                : 'Select 1–5 on all five criteria to submit.'}
            </span>
          )}

          {!isReadOnly && (
            <button
              type="submit"
              disabled={isPending || !allRated || isSubmittedClean}
              className={cn(
                'inline-flex items-center gap-2 rounded-lg px-4 py-2 text-[13.5px] font-semibold transition-colors duration-150',
                isSubmittedClean
                  ? 'cursor-default border border-slate-200 bg-slate-100 text-slate-500'
                  : 'cursor-pointer bg-[var(--brand)] text-white shadow-2xs hover:bg-[var(--brand-hover)] disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-400 disabled:shadow-none',
              )}
            >
              {isSubmittedClean ? (
                <>
                  <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                  <span>Submitted</span>
                </>
              ) : (
                <>
                  <Save className="h-4 w-4" />
                  <span>{isPending ? 'Submitting...' : 'Submit'}</span>
                </>
              )}
            </button>
          )}
        </div>
      </div>
    </form>
  );
}
