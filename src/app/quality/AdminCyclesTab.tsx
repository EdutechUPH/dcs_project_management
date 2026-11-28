'use client';

import React, { useMemo, useState, useTransition } from 'react';
import {
  AlertTriangle,
  BarChart3,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  ExternalLink,
  Lock,
  Play,
  Plus,
  RefreshCw,
  RotateCcw,
  Trash2,
  Users,
} from 'lucide-react';
import { toast } from 'sonner';
import {
  PEER_REVIEW_CRITERIA,
  classifyPeerReviewParticipants,
  formatVideoDuration,
  rowOverallScore,
  selectionTierLabel,
  summarizePeerReviewsForEditor,
  type AdminPeerReviewAssignment,
  type AnonymizedPeerReviewResult,
  type PeerReviewCycle,
  type PeerReviewProfileOption,
} from '@/lib/peer-review';
import { formatDate } from '@/lib/dates';
import { cn } from '@/lib/utils';
import ConfirmationModal from '@/components/ConfirmationModal';
import {
  createPeerReviewCycle,
  deletePeerReviewCycle,
  regenerateCycleAssignments,
  updatePeerReviewCycleStatus,
} from './actions';

interface TermOption {
  id: number;
  name: string;
  yearName: string | null;
}

interface AdminCyclesTabProps {
  cycles: PeerReviewCycle[];
  allAssignments: AdminPeerReviewAssignment[];
  allResults: AnonymizedPeerReviewResult[];
  profiles: PeerReviewProfileOption[];
  terms: TermOption[];
  defaultPeriodStart: string;
  defaultPeriodEnd: string;
  defaultTermId: number | null;
  defaultCycleName: string;
}

export function AdminCyclesTab({
  cycles,
  allAssignments,
  allResults,
  profiles,
  terms,
  defaultPeriodStart,
  defaultPeriodEnd,
  defaultTermId,
  defaultCycleName,
}: AdminCyclesTabProps) {
  const classified = useMemo(() => classifyPeerReviewParticipants(profiles), [profiles]);
  const profileById = useMemo(
    () => new Map(profiles.map((p) => [p.id, p])),
    [profiles],
  );

  // Create form state
  const [showCreateForm, setShowCreateForm] = useState(cycles.length === 0);
  const [name, setName] = useState(defaultCycleName);
  const [termId, setTermId] = useState<string>(defaultTermId ? String(defaultTermId) : '');
  const [periodStart, setPeriodStart] = useState(defaultPeriodStart);
  const [periodEnd, setPeriodEnd] = useState(defaultPeriodEnd);
  const [dueDate, setDueDate] = useState('');
  const [nonEditorQuota, setNonEditorQuota] = useState<1 | 2>(1);
  const [notes, setNotes] = useState('');

  const [selectedEditorIds, setSelectedEditorIds] = useState<string[]>(() =>
    classified.editors.map((p) => p.id),
  );
  const [selectedNonEditorIds, setSelectedNonEditorIds] = useState<string[]>(() =>
    classified.nonEditors.map((p) => p.id),
  );
  const [selectedAdminIds, setSelectedAdminIds] = useState<string[]>([]);

  // Active cycle inspector state
  const [selectedCycleId, setSelectedCycleId] = useState<number | null>(
    cycles[0]?.id ?? null,
  );
  const [inspectorView, setInspectorView] = useState<'progress' | 'results'>('progress');
  const [expandedEditorId, setExpandedEditorId] = useState<string | null>(null);
  const [lastWarnings, setLastWarnings] = useState<string[]>([]);

  // Confirmation modal state
  const [confirmAction, setConfirmAction] = useState<
    | { type: 'open'; cycle: PeerReviewCycle }
    | { type: 'close'; cycle: PeerReviewCycle }
    | { type: 'reopen'; cycle: PeerReviewCycle }
    | { type: 'delete'; cycle: PeerReviewCycle }
    | null
  >(null);

  const [isPending, startTransition] = useTransition();

  const activeCycle =
    cycles.find((c) => c.id === selectedCycleId) ?? cycles[0] ?? null;

  const cycleAssignments = useMemo(
    () => (activeCycle ? allAssignments.filter((a) => a.cycle_id === activeCycle.id) : []),
    [allAssignments, activeCycle],
  );

  const cycleResults = useMemo(
    () => (activeCycle ? allResults.filter((r) => r.cycle_id === activeCycle.id) : []),
    [allResults, activeCycle],
  );

  // Per-evaluator progress for the selected cycle
  const evaluatorProgress = useMemo(() => {
    const map = new Map<
      string,
      {
        evaluatorId: string;
        name: string;
        group: 'editor' | 'non_editor';
        total: number;
        submitted: number;
      }
    >();
    for (const a of cycleAssignments) {
      const existing = map.get(a.evaluator_id) ?? {
        evaluatorId: a.evaluator_id,
        name: profileById.get(a.evaluator_id)?.full_name ?? 'Unknown member',
        group: a.evaluator_group,
        total: 0,
        submitted: 0,
      };
      existing.total += 1;
      if (a.status === 'Submitted') existing.submitted += 1;
      map.set(a.evaluator_id, existing);
    }
    return [...map.values()].sort((a, b) => {
      if (a.group !== b.group) return a.group === 'editor' ? -1 : 1;
      return a.name.localeCompare(b.name);
    });
  }, [cycleAssignments, profileById]);

  // Per-editor scorecard for the selected cycle
  const editorScorecards = useMemo(() => {
    const editorIds = [...new Set(cycleAssignments.map((a) => a.editor_id))];
    return editorIds
      .map((editorId) => ({
        editorId,
        name: profileById.get(editorId)?.full_name ?? 'Unknown editor',
        assignedCount: cycleAssignments.filter((a) => a.editor_id === editorId).length,
        summary: summarizePeerReviewsForEditor(cycleResults, editorId),
      }))
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [cycleAssignments, cycleResults, profileById]);

  const toggleInList = (
    id: string,
    setter: React.Dispatch<React.SetStateAction<string[]>>,
  ) => {
    setter((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const estimatedEditorAssignments =
    selectedEditorIds.length >= 2
      ? selectedEditorIds.length * (selectedEditorIds.length - 1)
      : 0;
  const totalNonEditors = selectedNonEditorIds.length + selectedAdminIds.length;
  const estimatedNonEditorAssignments =
    selectedEditorIds.length > 0
      ? totalNonEditors * Math.min(nonEditorQuota, selectedEditorIds.length)
      : 0;

  const handleCreateCycle = (e: React.FormEvent) => {
    e.preventDefault();
    startTransition(async () => {
      const res = await createPeerReviewCycle({
        name,
        termId: termId ? Number(termId) : null,
        periodStart,
        periodEnd,
        dueDate: dueDate || null,
        nonEditorQuota,
        notes: notes || null,
        editorIds: selectedEditorIds,
        nonEditorIds: [...selectedNonEditorIds, ...selectedAdminIds],
      });

      if (!res.ok) {
        toast.error(res.error);
        return;
      }

      setSelectedCycleId(res.data.cycleId);
      setShowCreateForm(false);
      setLastWarnings(res.data.warnings);
      toast.success(
        `Draft cycle created: ${res.data.totalAssignments} assignments across ${res.data.uniqueVideos} unique videos.`,
      );
    });
  };

  const handleReroll = (cycleId: number) => {
    startTransition(async () => {
      const res = await regenerateCycleAssignments(cycleId);
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      setLastWarnings(res.data.warnings);
      toast.success(
        `Re-rolled: ${res.data.totalAssignments} assignments across ${res.data.uniqueVideos} unique videos.`,
      );
    });
  };

  const executeConfirmedAction = () => {
    if (!confirmAction) return;
    const action = confirmAction;
    setConfirmAction(null);

    startTransition(async () => {
      if (action.type === 'delete') {
        const res = await deletePeerReviewCycle(action.cycle.id);
        if (!res.ok) {
          toast.error(res.error);
          return;
        }
        toast.success(`Deleted "${action.cycle.name}".`);
        setSelectedCycleId(cycles.find((c) => c.id !== action.cycle.id)?.id ?? null);
        return;
      }

      const nextStatus =
        action.type === 'open' || action.type === 'reopen' ? 'Open' : 'Closed';
      const res = await updatePeerReviewCycleStatus(action.cycle.id, nextStatus);
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success(
        nextStatus === 'Open'
          ? `"${action.cycle.name}" is now open for team reviews.`
          : `"${action.cycle.name}" is now closed. Anonymized scores are published to editors and Individual Reports.`,
      );
    });
  };

  const submittedInCycle = cycleAssignments.filter((a) => a.status === 'Submitted').length;
  const totalInCycle = cycleAssignments.length;
  const uniqueVideosInCycle = new Set(cycleAssignments.map((a) => a.video_id)).size;
  const fallbackCountInCycle = cycleAssignments.filter(
    (a) => a.selection_tier && a.selection_tier !== 'ideal' && a.selection_tier !== 'ai_or_translation',
  ).length;

  return (
    <div className="space-y-6">
      {/* Top action bar */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <h2 className="font-display text-[17px] font-bold tracking-tight text-slate-900">
          Semester review cycles
        </h2>

        <button
          type="button"
          onClick={() => setShowCreateForm((prev) => !prev)}
          className="inline-flex cursor-pointer items-center gap-2 self-start rounded-lg bg-[var(--brand)] px-4 py-2 text-[13.5px] font-semibold text-white shadow-2xs transition-colors duration-150 hover:bg-[var(--brand-hover)] sm:self-auto"
        >
          <Plus className="h-4 w-4" />
          <span>{showCreateForm ? 'Close form' : 'New semester cycle'}</span>
        </button>
      </div>

      {/* Warnings from latest draw */}
      {lastWarnings.length > 0 && (
        <div className="flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-[13px] text-amber-900">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
          <div className="space-y-1">
            <p className="font-semibold">Randomization notes</p>
            <ul className="list-disc space-y-0.5 pl-4">
              {lastWarnings.map((w, i) => (
                <li key={i}>{w}</li>
              ))}
            </ul>
          </div>
        </div>
      )}

      {/* Create New Cycle Form */}
      {showCreateForm && (
        <form
          onSubmit={handleCreateCycle}
          className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs"
        >
          <div className="border-b border-slate-100 bg-slate-50/60 px-6 py-4">
            <h3 className="font-display text-[15px] font-bold text-slate-900">
              Create peer review cycle
            </h3>
          </div>

          <div className="space-y-6 p-6">
            {/* Cycle details */}
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <div className="sm:col-span-2 lg:col-span-2">
                <label className="block text-[13px] font-semibold text-slate-700">
                  Cycle name
                </label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Term 1261 Peer Review"
                  className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-[13.5px] text-slate-900 focus:border-[var(--brand)] focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-[13px] font-semibold text-slate-700">
                  Linked term <span className="font-normal text-slate-400">(optional)</span>
                </label>
                <select
                  value={termId}
                  onChange={(e) => setTermId(e.target.value)}
                  className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-[13.5px] text-slate-900 focus:border-[var(--brand)] focus:outline-none"
                >
                  <option value="">No specific term</option>
                  {terms.map((t) => (
                    <option key={t.id} value={String(t.id)}>
                      Term {t.name}
                      {t.yearName ? ` (${t.yearName})` : ''}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[13px] font-semibold text-slate-700">
                  Video completion window — from
                </label>
                <input
                  type="date"
                  required
                  value={periodStart}
                  onChange={(e) => setPeriodStart(e.target.value)}
                  className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-[13.5px] text-slate-900 focus:border-[var(--brand)] focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-[13px] font-semibold text-slate-700">
                  Video completion window — to
                </label>
                <input
                  type="date"
                  required
                  value={periodEnd}
                  onChange={(e) => setPeriodEnd(e.target.value)}
                  className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-[13.5px] text-slate-900 focus:border-[var(--brand)] focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-[13px] font-semibold text-slate-700">
                  Review due date <span className="font-normal text-slate-400">(optional)</span>
                </label>
                <input
                  type="date"
                  value={dueDate}
                  onChange={(e) => setDueDate(e.target.value)}
                  className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-[13.5px] text-slate-900 focus:border-[var(--brand)] focus:outline-none"
                />
              </div>
            </div>

            {/* Quota + Notes */}
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="block text-[13px] font-semibold text-slate-700">
                  Videos per non-editor reviewer
                </label>
                <div className="mt-2 inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5">
                  {([1, 2] as const).map((q) => (
                    <button
                      key={q}
                      type="button"
                      onClick={() => setNonEditorQuota(q)}
                      className={cn(
                        'cursor-pointer rounded-md px-4 py-1.5 text-[13px] font-semibold transition-colors duration-150',
                        nonEditorQuota === q
                          ? 'bg-[var(--brand)] text-white shadow-2xs'
                          : 'text-slate-600 hover:text-slate-900',
                      )}
                    >
                      {q} {q === 1 ? 'video each' : 'videos each'}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-[13px] font-semibold text-slate-700">
                  Instructions for reviewers{' '}
                  <span className="font-normal text-slate-400">(optional)</span>
                </label>
                <textarea
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="e.g. Please submit your ratings by Friday before our semester quality sync."
                  className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-[13px] text-slate-900 focus:border-[var(--brand)] focus:outline-none"
                />
              </div>
            </div>

            {/* Participants picker */}
            <div className="space-y-4 border-t border-slate-100 pt-5">
              <h4 className="text-[14px] font-bold text-slate-900">Participants</h4>

              <div className="grid gap-4 lg:grid-cols-3">
                {/* Video Editors */}
                <div className="rounded-xl border border-slate-200 bg-slate-50/50 p-4">
                  <div className="mb-2.5 flex items-center justify-between">
                    <span className="text-[13px] font-bold text-slate-900">
                      Video editors ({selectedEditorIds.length}/{classified.editors.length})
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        setSelectedEditorIds(
                          selectedEditorIds.length === classified.editors.length
                            ? []
                            : classified.editors.map((p) => p.id),
                        )
                      }
                      className="cursor-pointer text-xs font-medium text-[var(--brand)] hover:underline"
                    >
                      {selectedEditorIds.length === classified.editors.length ? 'Clear' : 'All'}
                    </button>
                  </div>
                  <div className="space-y-1.5">
                    {classified.editors.map((p) => (
                      <label
                        key={p.id}
                        className="flex cursor-pointer items-center gap-2.5 rounded-lg px-2 py-1.5 text-[13px] text-slate-800 hover:bg-white"
                      >
                        <input
                          type="checkbox"
                          checked={selectedEditorIds.includes(p.id)}
                          onChange={() => toggleInList(p.id, setSelectedEditorIds)}
                          className="h-4 w-4 rounded border-slate-300 text-[var(--brand)] focus:ring-[var(--brand)]"
                        />
                        <span className="truncate font-medium">{p.full_name}</span>
                      </label>
                    ))}
                  </div>
                </div>

                {/* Non-Editors (IDs + Sound Engineer + Graphic Designer) */}
                <div className="rounded-xl border border-slate-200 bg-slate-50/50 p-4">
                  <div className="mb-2.5 flex items-center justify-between">
                    <span className="text-[13px] font-bold text-slate-900">
                      IDs &amp; specialists ({selectedNonEditorIds.length}/
                      {classified.nonEditors.length})
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        setSelectedNonEditorIds(
                          selectedNonEditorIds.length === classified.nonEditors.length
                            ? []
                            : classified.nonEditors.map((p) => p.id),
                        )
                      }
                      className="cursor-pointer text-xs font-medium text-[var(--brand)] hover:underline"
                    >
                      {selectedNonEditorIds.length === classified.nonEditors.length
                        ? 'Clear'
                        : 'All'}
                    </button>
                  </div>
                  <div className="space-y-1.5">
                    {classified.nonEditors.map((p) => (
                      <label
                        key={p.id}
                        className="flex cursor-pointer items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-[13px] text-slate-800 hover:bg-white"
                      >
                        <span className="flex min-w-0 items-center gap-2.5">
                          <input
                            type="checkbox"
                            checked={selectedNonEditorIds.includes(p.id)}
                            onChange={() => toggleInList(p.id, setSelectedNonEditorIds)}
                            className="h-4 w-4 shrink-0 rounded border-slate-300 text-[var(--brand)] focus:ring-[var(--brand)]"
                          />
                          <span className="truncate font-medium">{p.full_name}</span>
                        </span>
                        <span className="shrink-0 text-[11px] text-slate-400">
                          {p.default_project_role || 'ID'}
                        </span>
                      </label>
                    ))}
                  </div>
                </div>

                {/* Admins (Optional, excluded by default) */}
                <div className="rounded-xl border border-slate-200 bg-slate-50/50 p-4">
                  <div className="mb-2.5 flex items-center justify-between">
                    <span className="text-[13px] font-bold text-slate-900">
                      Admins ({selectedAdminIds.length}/{classified.admins.length})
                    </span>
                    <span className="text-[11px] text-slate-400">Optional</span>
                  </div>
                  <div className="space-y-1.5">
                    {classified.admins.map((p) => (
                      <label
                        key={p.id}
                        className="flex cursor-pointer items-center gap-2.5 rounded-lg px-2 py-1.5 text-[13px] text-slate-800 hover:bg-white"
                      >
                        <input
                          type="checkbox"
                          checked={selectedAdminIds.includes(p.id)}
                          onChange={() => toggleInList(p.id, setSelectedAdminIds)}
                          className="h-4 w-4 rounded border-slate-300 text-[var(--brand)] focus:ring-[var(--brand)]"
                        />
                        <span className="truncate font-medium">{p.full_name}</span>
                      </label>
                    ))}
                  </div>
                </div>
              </div>
            </div>

            {/* Footer with live estimate + submit */}
            <div className="flex flex-col gap-3 border-t border-slate-100 pt-4 sm:flex-row sm:items-center sm:justify-between">
              <p className="text-[13px] text-slate-600 tabular-nums">
                Estimated draw:{' '}
                <strong className="font-semibold text-slate-900">
                  {estimatedEditorAssignments + estimatedNonEditorAssignments} reviews
                </strong>{' '}
                ({estimatedEditorAssignments} editor-to-editor + {estimatedNonEditorAssignments}{' '}
                non-editor) · prioritizes approved 1–10 min studio videos.
              </p>

              <button
                type="submit"
                disabled={isPending || selectedEditorIds.length < 2}
                className="inline-flex cursor-pointer items-center justify-center gap-2 rounded-lg bg-[var(--brand)] px-4 py-2 text-[13.5px] font-semibold text-white shadow-2xs transition-colors duration-150 hover:bg-[var(--brand-hover)] disabled:cursor-not-allowed disabled:opacity-50"
              >
                <RefreshCw className={cn('h-4 w-4', isPending && 'animate-spin')} />
                <span>{isPending ? 'Generating...' : 'Generate draft cycle'}</span>
              </button>
            </div>
          </div>
        </form>
      )}

      {/* Existing Cycles Selector + Inspector */}
      {cycles.length > 0 && activeCycle && (
        <div className="space-y-5">
          {/* Cycle switcher pills */}
          <div className="flex flex-wrap gap-2">
            {cycles.map((c) => {
              const selected = c.id === activeCycle.id;
              const rows = allAssignments.filter((a) => a.cycle_id === c.id);
              const done = rows.filter((a) => a.status === 'Submitted').length;
              return (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setSelectedCycleId(c.id)}
                  className={cn(
                    'flex cursor-pointer items-center gap-2.5 rounded-xl border px-3.5 py-2 text-left text-[13px] transition-colors duration-150',
                    selected
                      ? 'border-[var(--brand)] bg-blue-50/70 text-slate-900'
                      : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50',
                  )}
                >
                  <span className="font-semibold">{c.name}</span>
                  <span
                    className={cn(
                      'rounded-full px-2 py-0.5 text-[11px] font-semibold',
                      c.status === 'Open'
                        ? 'bg-emerald-100 text-emerald-800'
                        : c.status === 'Draft'
                          ? 'bg-amber-100 text-amber-800'
                          : 'bg-slate-200 text-slate-700',
                    )}
                  >
                    {c.status}
                  </span>
                  <span className="text-xs text-slate-500 tabular-nums">
                    {done}/{rows.length}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Active Cycle Header & Controls */}
          <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
            <div className="flex flex-col gap-4 border-b border-slate-100 p-5 sm:flex-row sm:items-center sm:justify-between">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2.5">
                  <h3 className="font-display text-[17px] font-bold text-slate-900">
                    {activeCycle.name}
                  </h3>
                  <span
                    className={cn(
                      'rounded-full border px-2.5 py-0.5 text-xs font-semibold',
                      activeCycle.status === 'Open'
                        ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                        : activeCycle.status === 'Draft'
                          ? 'border-amber-200 bg-amber-50 text-amber-700'
                          : 'border-slate-200 bg-slate-100 text-slate-600',
                    )}
                  >
                    {activeCycle.status}
                  </span>
                </div>
                <p className="text-[13px] text-slate-500 tabular-nums">
                  Window: {formatDate(activeCycle.period_start)} –{' '}
                  {formatDate(activeCycle.period_end)}
                  {' · '}
                  {submittedInCycle}/{totalInCycle} reviews submitted
                  {' · '}
                  {uniqueVideosInCycle} unique videos
                  {fallbackCountInCycle > 0 && ` · ${fallbackCountInCycle} fallback picks`}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {activeCycle.status === 'Draft' && (
                  <>
                    <button
                      type="button"
                      disabled={isPending}
                      onClick={() => handleReroll(activeCycle.id)}
                      className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-[13px] font-semibold text-slate-700 transition-colors duration-150 hover:bg-slate-50 disabled:opacity-50"
                    >
                      <RefreshCw className={cn('h-4 w-4', isPending && 'animate-spin')} />
                      <span>Re-roll videos</span>
                    </button>
                    <button
                      type="button"
                      disabled={isPending}
                      onClick={() => setConfirmAction({ type: 'open', cycle: activeCycle })}
                      className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-2 text-[13px] font-semibold text-white transition-colors duration-150 hover:bg-emerald-700 disabled:opacity-50"
                    >
                      <Play className="h-4 w-4" />
                      <span>Open cycle</span>
                    </button>
                  </>
                )}

                {activeCycle.status === 'Open' && (
                  <button
                    type="button"
                    disabled={isPending}
                    onClick={() => setConfirmAction({ type: 'close', cycle: activeCycle })}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-[13px] font-semibold text-white transition-colors duration-150 hover:bg-slate-800 disabled:opacity-50"
                  >
                    <Lock className="h-4 w-4" />
                    <span>Close &amp; publish scores</span>
                  </button>
                )}

                {activeCycle.status === 'Closed' && (
                  <button
                    type="button"
                    disabled={isPending}
                    onClick={() => setConfirmAction({ type: 'reopen', cycle: activeCycle })}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-[13px] font-semibold text-slate-700 transition-colors duration-150 hover:bg-slate-50 disabled:opacity-50"
                  >
                    <RotateCcw className="h-4 w-4" />
                    <span>Reopen</span>
                  </button>
                )}

                <button
                  type="button"
                  disabled={isPending}
                  onClick={() => setConfirmAction({ type: 'delete', cycle: activeCycle })}
                  title="Delete cycle"
                  className="inline-flex cursor-pointer items-center justify-center rounded-lg border border-slate-200 bg-white p-2 text-slate-400 transition-colors duration-150 hover:border-rose-200 hover:bg-rose-50 hover:text-rose-600 disabled:opacity-50"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            </div>

            {/* Sub-view switcher: Progress & Assignments vs Team Quality Results */}
            <div className="flex items-center justify-between border-b border-slate-100 bg-slate-50/50 px-5 py-2.5">
              <div className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5">
                <button
                  type="button"
                  onClick={() => setInspectorView('progress')}
                  className={cn(
                    'inline-flex cursor-pointer items-center gap-1.5 rounded-md px-3 py-1.5 text-[13px] font-semibold transition-colors duration-150',
                    inspectorView === 'progress'
                      ? 'bg-slate-900 text-white'
                      : 'text-slate-600 hover:text-slate-900',
                  )}
                >
                  <Users className="h-3.5 w-3.5" />
                  <span>Progress &amp; assignments</span>
                </button>
                <button
                  type="button"
                  onClick={() => setInspectorView('results')}
                  className={cn(
                    'inline-flex cursor-pointer items-center gap-1.5 rounded-md px-3 py-1.5 text-[13px] font-semibold transition-colors duration-150',
                    inspectorView === 'results'
                      ? 'bg-slate-900 text-white'
                      : 'text-slate-600 hover:text-slate-900',
                  )}
                >
                  <BarChart3 className="h-3.5 w-3.5" />
                  <span>Team quality results ({submittedInCycle})</span>
                </button>
              </div>
            </div>

            {/* Sub-view A: Progress & Assignments */}
            {inspectorView === 'progress' ? (
              <div className="space-y-6 p-5">
                {/* Evaluator Completion Board */}
                <div>
                  <h4 className="mb-3 text-[13.5px] font-bold text-slate-900">
                    Reviewer completion ({evaluatorProgress.filter((e) => e.submitted === e.total).length}/
                    {evaluatorProgress.length} finished)
                  </h4>
                  <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                    {evaluatorProgress.map((ev) => {
                      const done = ev.submitted === ev.total;
                      const pct = ev.total > 0 ? (ev.submitted / ev.total) * 100 : 0;
                      return (
                        <div
                          key={ev.evaluatorId}
                          className="rounded-xl border border-slate-200 bg-slate-50/40 px-3.5 py-2.5"
                        >
                          <div className="flex items-center justify-between gap-2 text-[13px]">
                            <span className="truncate font-semibold text-slate-800">{ev.name}</span>
                            <span
                              className={cn(
                                'inline-flex shrink-0 items-center gap-1 text-xs font-semibold tabular-nums',
                                done ? 'text-emerald-700' : 'text-amber-700',
                              )}
                            >
                              {done ? (
                                <CheckCircle2 className="h-3.5 w-3.5" />
                              ) : (
                                <Clock className="h-3.5 w-3.5" />
                              )}
                              {ev.submitted}/{ev.total}
                            </span>
                          </div>
                          <div className="mt-1.5 flex items-center justify-between gap-2">
                            <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-200/70">
                              <div
                                className={cn(
                                  'h-full rounded-full',
                                  done ? 'bg-emerald-500' : 'bg-[var(--brand)]',
                                )}
                                style={{ width: `${pct}%` }}
                              />
                            </div>
                            <span className="text-[11px] text-slate-400">
                              {ev.group === 'editor' ? 'Editor' : 'Non-editor'}
                            </span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Admin Audit Table */}
                <div>
                  <h4 className="mb-2.5 text-[13.5px] font-bold text-slate-900">
                    Randomized assignment matrix (Admin-only audit)
                  </h4>
                  <div className="overflow-x-auto rounded-xl border border-slate-200">
                    <table className="w-full text-left text-[13px]">
                      <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-500">
                        <tr>
                          <th className="px-3.5 py-2.5">Reviewer</th>
                          <th className="px-3.5 py-2.5">Editor</th>
                          <th className="px-3.5 py-2.5">Sampled video</th>
                          <th className="px-3.5 py-2.5">Selection</th>
                          <th className="px-3.5 py-2.5 text-right">Status / Avg</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {cycleAssignments.map((a) => {
                          const evaluator = profileById.get(a.evaluator_id)?.full_name ?? '—';
                          const editor = profileById.get(a.editor_id)?.full_name ?? '—';
                          const dur = formatVideoDuration(a.duration_minutes, a.duration_seconds);
                          const tier = selectionTierLabel(a.selection_tier);
                          const avg = rowOverallScore(a);
                          return (
                            <tr key={a.id} className="hover:bg-slate-50/70">
                              <td className="px-3.5 py-2.5 font-medium text-slate-900">
                                {evaluator}
                                <span className="ml-1.5 text-[11px] font-normal text-slate-400">
                                  ({a.evaluator_group === 'editor' ? 'Editor' : 'Non-ed'})
                                </span>
                              </td>
                              <td className="px-3.5 py-2.5 text-slate-700">{editor}</td>
                              <td className="max-w-xs px-3.5 py-2.5">
                                <div className="flex items-center gap-1.5">
                                  <span className="truncate font-medium text-slate-800">
                                    {a.video_title}
                                  </span>
                                  {a.video_link && (
                                    <a
                                      href={a.video_link}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="shrink-0 text-[var(--brand)] hover:text-[var(--brand-hover)]"
                                      title="Open video link"
                                    >
                                      <ExternalLink className="h-3.5 w-3.5" />
                                    </a>
                                  )}
                                </div>
                                <p className="truncate text-xs text-slate-500">
                                  {a.course_name}
                                  {dur ? ` · ${dur}` : ''}
                                </p>
                              </td>
                              <td className="px-3.5 py-2.5">
                                <span
                                  className={cn(
                                    'inline-block rounded-md px-2 py-0.5 text-[11px] font-medium',
                                    tier.tone === 'good'
                                      ? 'bg-emerald-50 text-emerald-700'
                                      : tier.tone === 'warn'
                                        ? 'bg-amber-50 text-amber-800'
                                        : 'bg-slate-100 text-slate-600',
                                  )}
                                >
                                  {tier.label}
                                </span>
                              </td>
                              <td className="px-3.5 py-2.5 text-right tabular-nums">
                                {a.status === 'Submitted' && avg != null ? (
                                  <span className="font-bold text-emerald-700">
                                    {avg.toFixed(1)} / 5
                                  </span>
                                ) : (
                                  <span className="text-xs font-medium text-amber-600">
                                    Pending
                                  </span>
                                )}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            ) : (
              /* Sub-view B: Team Quality Results */
              <div className="p-5">
                {submittedInCycle === 0 ? (
                  <p className="py-8 text-center text-[13.5px] text-slate-500">
                    No ratings have been submitted in this cycle yet.
                  </p>
                ) : (
                  <div className="space-y-4">
                    <div className="overflow-x-auto rounded-xl border border-slate-200">
                      <table className="w-full text-left text-[13px]">
                        <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-500">
                          <tr>
                            <th className="px-4 py-2.5">Editor</th>
                            <th className="px-3 py-2.5 text-right">Reviews</th>
                            <th className="px-3 py-2.5 text-right">Overall</th>
                            {PEER_REVIEW_CRITERIA.map((c) => (
                              <th key={c.key} className="px-3 py-2.5 text-right">
                                {c.shortLabel}
                              </th>
                            ))}
                            <th className="w-10 px-2 py-2.5" />
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {editorScorecards.map((row) => {
                            const isOpen = expandedEditorId === row.editorId;
                            return (
                              <React.Fragment key={row.editorId}>
                                <tr
                                  onClick={() =>
                                    setExpandedEditorId(isOpen ? null : row.editorId)
                                  }
                                  className="cursor-pointer hover:bg-slate-50/70"
                                >
                                  <td className="px-4 py-3 font-semibold text-slate-900">
                                    {row.name}
                                  </td>
                                  <td className="px-3 py-3 text-right text-slate-600 tabular-nums">
                                    {row.summary?.reviewCount ?? 0}/{row.assignedCount}
                                  </td>
                                  <td className="px-3 py-3 text-right font-bold text-[var(--brand)] tabular-nums">
                                    {row.summary?.overallScore != null
                                      ? row.summary.overallScore.toFixed(2)
                                      : '—'}
                                  </td>
                                  {PEER_REVIEW_CRITERIA.map((c) => {
                                    const crit = row.summary?.criteria.find((x) => x.key === c.key);
                                    return (
                                      <td
                                        key={c.key}
                                        className="px-3 py-3 text-right text-slate-700 tabular-nums"
                                      >
                                        {crit?.score != null ? crit.score.toFixed(1) : '—'}
                                      </td>
                                    );
                                  })}
                                  <td className="px-2 py-3 text-slate-400">
                                    {isOpen ? (
                                      <ChevronUp className="h-4 w-4" />
                                    ) : (
                                      <ChevronDown className="h-4 w-4" />
                                    )}
                                  </td>
                                </tr>

                                {isOpen && row.summary && (
                                  <tr>
                                    <td colSpan={9} className="bg-slate-50/70 px-4 py-3">
                                      <div className="space-y-2">
                                        {row.summary.videos.map((v, idx) => (
                                          <div
                                            key={`${v.video_id}-${idx}`}
                                            className="rounded-lg border border-slate-200 bg-white p-3 text-xs"
                                          >
                                            <div className="flex flex-wrap items-center justify-between gap-2">
                                              <div>
                                                <span className="font-semibold text-slate-900">
                                                  {v.video_title}
                                                </span>
                                                <span className="ml-2 text-slate-500">
                                                  {v.course_name}
                                                </span>
                                              </div>
                                              <span className="font-bold text-slate-900 tabular-nums">
                                                {v.overall != null ? `${v.overall.toFixed(1)} / 5` : '—'}
                                              </span>
                                            </div>
                                            <div className="mt-1.5 flex flex-wrap gap-3 text-slate-600 tabular-nums">
                                              {PEER_REVIEW_CRITERIA.map((c) => (
                                                <span key={c.key}>
                                                  {c.shortLabel}:{' '}
                                                  <strong className="text-slate-900">
                                                    {v.scores[c.key] ?? '—'}
                                                  </strong>
                                                </span>
                                              ))}
                                            </div>
                                            {v.notes && (
                                              <p className="mt-2 rounded bg-slate-50 px-2.5 py-1.5 text-slate-700">
                                                “{v.notes}”
                                              </p>
                                            )}
                                          </div>
                                        ))}
                                      </div>
                                    </td>
                                  </tr>
                                )}
                              </React.Fragment>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Confirmation Modal */}
      {confirmAction && (
        <ConfirmationModal
          isOpen
          onClose={() => setConfirmAction(null)}
          onConfirm={executeConfirmedAction}
          title={
            confirmAction.type === 'open'
              ? `Open "${confirmAction.cycle.name}"?`
              : confirmAction.type === 'close'
                ? `Close "${confirmAction.cycle.name}" and publish scores?`
                : confirmAction.type === 'reopen'
                  ? `Reopen "${confirmAction.cycle.name}"?`
                  : `Delete "${confirmAction.cycle.name}"?`
          }
          description={
            confirmAction.type === 'open'
              ? 'All selected reviewers will immediately see their randomized blind videos under Quality & Peer Review and can begin submitting ratings.'
              : confirmAction.type === 'close'
                ? 'Ratings will be locked. Each editor will be able to view their own anonymized average scores and reviewed videos (without seeing who rated them), and the scores will appear on their Individual Report.'
                : confirmAction.type === 'reopen'
                  ? 'Reviewers will be able to submit or update ratings again, and scores will temporarily hide from non-admin editors until the cycle is closed again.'
                  : 'This permanently removes this peer review cycle and all associated ratings. This cannot be undone.'
          }
          confirmText={
            confirmAction.type === 'open'
              ? 'Open cycle'
              : confirmAction.type === 'close'
                ? 'Close & publish'
                : confirmAction.type === 'reopen'
                  ? 'Reopen cycle'
                  : 'Delete cycle'
          }
          variant={confirmAction.type === 'delete' ? 'danger' : 'warning'}
        />
      )}
    </div>
  );
}
