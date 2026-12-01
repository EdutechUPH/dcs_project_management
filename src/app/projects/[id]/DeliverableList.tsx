'use client';

import { useMemo, useState, useTransition } from 'react';
import {
  AlertCircle,
  ArrowDown,
  ArrowUp,
  Calendar,
  CalendarClock,
  ChevronDown,
  ExternalLink,
  Layers,
  Pencil,
  Plus,
  RotateCcw,
  Send,
  Sparkles,
  Trash2,
  User,
  X,
} from 'lucide-react';
import { toast } from 'sonner';
import {
  BRAND_BUTTON_CLASS,
  BRAND_GHOST_BUTTON_CLASS,
  FIELD_INPUT_CLASS,
  FormSectionCard,
} from '@/components/projects/FormPrimitives';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import {
  daysUntil,
  deadlineFor,
  deadlineLabel,
  formatDateShort,
  hasOwnDeadline,
  toDateInput,
} from '@/lib/dates';
import {
  deliverableTypesForCategory,
  getCategoryConfig,
  type ProjectCategory,
} from '@/lib/project-categories';
import {
  type DeliverableStatus,
  type Profile,
  type ProjectDeliverable,
} from '@/lib/types';
import { cn } from '@/lib/utils';
import {
  addDeliverable,
  bulkAddDeliverables,
  bulkUpdateDeliverableDeadlines,
  deleteDeliverable,
  moveDeliverable,
  updateDeliverable,
} from './actions';

const STATUS_OPTIONS: { value: DeliverableStatus; label: string; dot: string; pill: string }[] = [
  {
    value: 'Requested',
    label: 'Requested',
    dot: 'bg-slate-400',
    pill: 'border-slate-200 bg-slate-100 text-slate-700',
  },
  {
    value: 'In Progress',
    label: 'In Progress',
    dot: 'bg-amber-500',
    pill: 'border-amber-200 bg-amber-50 text-amber-800',
  },
  {
    value: 'Review',
    label: 'Review (client)',
    dot: 'bg-blue-500',
    pill: 'border-blue-200 bg-blue-50 text-blue-700',
  },
  {
    value: 'Done',
    label: 'Done',
    dot: 'bg-emerald-500',
    pill: 'border-emerald-200 bg-emerald-50 text-emerald-700',
  },
];

const STATUS_STYLE: Record<DeliverableStatus, string> = {
  Requested: 'border-slate-200 bg-slate-100 text-slate-700',
  'In Progress': 'border-amber-200 bg-amber-50 text-amber-800',
  Review: 'border-blue-200 bg-blue-50 text-blue-700',
  Done: 'border-emerald-200 bg-emerald-50 text-emerald-700',
};

type Props = {
  projectId: number;
  projectCategory?: ProjectCategory;
  projectDueDate?: string | null;
  deliverables: ProjectDeliverable[];
  profiles: Profile[];
  adminDesignTypes?: string[];
  projectDesignTypes?: string[] | null;
  defaultAssigneeId?: string | null;
  currentUserId?: string | null;
  tableAvailable: boolean;
};

export default function DeliverableList({
  projectId,
  projectCategory = 'Graphic Design',
  projectDueDate,
  deliverables,
  profiles,
  adminDesignTypes = [],
  projectDesignTypes = null,
  defaultAssigneeId = null,
  currentUserId = null,
  tableAvailable,
}: Props) {
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  const categoryCfg = getCategoryConfig(projectCategory);
  const typeOptions = useMemo(() => {
    const base = deliverableTypesForCategory(projectCategory, adminDesignTypes);
    const extras = deliverables.map(d => d.deliverable_type).filter(Boolean);
    return Array.from(new Set([...base, ...extras]));
  }, [projectCategory, adminDesignTypes, deliverables]);

  // Quick-add form state
  const [newTitle, setNewTitle] = useState('');
  const [newType, setNewType] = useState<string>(typeOptions[0] ?? 'Graphic Design');
  const [newAssigneeId, setNewAssigneeId] = useState<string>(defaultAssigneeId ?? '');
  const [newDueDate, setNewDueDate] = useState<string>('');
  const [newAssetUrl, setNewAssetUrl] = useState<string>('');
  const [filterMine, setFilterMine] = useState(false);

  // Popover / modal states
  const [openStatusId, setOpenStatusId] = useState<number | null>(null);
  const [openDateId, setOpenDateId] = useState<number | null>(null);
  const [inlineDateVal, setInlineDateVal] = useState<string>('');
  const [reviewPrompt, setReviewPrompt] = useState<{
    item: ProjectDeliverable;
    targetStatus: 'Review' | 'Done';
    assetUrl: string;
  } | null>(null);
  const [isScheduleOpen, setIsScheduleOpen] = useState(false);
  const [scheduleDraft, setScheduleDraft] = useState<Record<number, string>>({});

  // Inline edit state for asset URL / notes / title
  const [editingId, setEditingId] = useState<number | null>(null);
  const [editDraft, setEditDraft] = useState<{
    title: string;
    deliverable_type: string;
    assignee_id: string;
    asset_url: string;
    notes: string;
  }>({
    title: '',
    deliverable_type: typeOptions[0] ?? 'Graphic Design',
    assignee_id: '',
    asset_url: '',
    notes: '',
  });

  const activeProfiles = profiles.filter(p => p.is_active !== false);
  const profileNameById = new Map(profiles.map(p => [p.id, p.full_name]));
  const doneCount = deliverables.filter(d => d.status === 'Done').length;

  const myDeliverableCount = currentUserId
    ? deliverables.filter(d => d.assignee_id === currentUserId).length
    : 0;
  const showMineToggle =
    Boolean(currentUserId) && myDeliverableCount > 0 && myDeliverableCount < deliverables.length;

  const displayedDeliverables = filterMine && currentUserId
    ? deliverables.filter(d => d.assignee_id === currentUserId)
    : deliverables;

  // Missing items from the Graphic Design Brief that haven't been created as deliverables yet
  const unseededBriefTypes = useMemo(() => {
    if (!projectDesignTypes || projectDesignTypes.length === 0) return [];
    const existingTypes = new Set(
      deliverables.map(d => d.deliverable_type.trim().toLowerCase()),
    );
    const existingTitles = new Set(deliverables.map(d => d.title.trim().toLowerCase()));
    return projectDesignTypes.filter(
      t =>
        !existingTypes.has(t.trim().toLowerCase()) &&
        !existingTitles.has(t.trim().toLowerCase()),
    );
  }, [projectDesignTypes, deliverables]);

  const handleSeedFromBrief = () => {
    if (unseededBriefTypes.length === 0) return;
    setError(null);
    startTransition(async () => {
      const res = await bulkAddDeliverables(
        projectId,
        unseededBriefTypes.map(t => ({
          title: t,
          deliverable_type: t,
          assignee_id: defaultAssigneeId,
        })),
      );
      if ('error' in res) {
        setError(res.error);
        toast.error(res.error);
      } else {
        toast.success(`Added ${res.added} ${res.added === 1 ? 'deliverable' : 'deliverables'} from brief`);
      }
    });
  };

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim()) return;
    setError(null);
    startTransition(async () => {
      const res = await addDeliverable(projectId, {
        title: newTitle,
        deliverable_type: newType,
        assignee_id: newAssigneeId || null,
        due_date: newDueDate || null,
        asset_url: newAssetUrl || null,
      });
      if ('error' in res) {
        setError(res.error);
        toast.error(res.error);
      } else {
        setNewTitle('');
        setNewDueDate('');
        setNewAssetUrl('');
        toast.success('Deliverable added');
      }
    });
  };

  const commitStatusChange = (
    id: number,
    status: DeliverableStatus,
    assetUrl?: string,
  ) => {
    setError(null);
    setOpenStatusId(null);
    startTransition(async () => {
      const res = await updateDeliverable(id, projectId, {
        status,
        ...(assetUrl !== undefined ? { asset_url: assetUrl } : {}),
      });
      if ('error' in res) {
        setError(res.error);
        toast.error(res.error);
      } else {
        toast.success(`Status updated to ${status}`);
      }
    });
  };

  const handleStatusPick = (item: ProjectDeliverable, nextStatus: DeliverableStatus) => {
    if (nextStatus === item.status) {
      setOpenStatusId(null);
      return;
    }
    if (nextStatus === 'Review' && !item.asset_url?.trim()) {
      setOpenStatusId(null);
      setReviewPrompt({ item, targetStatus: 'Review', assetUrl: '' });
      return;
    }
    commitStatusChange(item.id, nextStatus);
  };

  const handleMove = (id: number, direction: 'up' | 'down') => {
    setError(null);
    startTransition(async () => {
      const res = await moveDeliverable(projectId, id, direction);
      if ('error' in res) {
        setError(res.error);
        toast.error(res.error);
      }
    });
  };

  const handleSaveInlineDate = (id: number, dueDate: string | null) => {
    setError(null);
    startTransition(async () => {
      const res = await updateDeliverable(id, projectId, { due_date: dueDate });
      if ('error' in res) {
        setError(res.error);
        toast.error(res.error);
      } else {
        setOpenDateId(null);
      }
    });
  };

  const openScheduleModal = () => {
    const initial: Record<number, string> = {};
    for (const d of deliverables) {
      initial[d.id] = toDateInput(d.due_date);
    }
    setScheduleDraft(initial);
    setIsScheduleOpen(true);
  };

  const handleSaveSchedule = () => {
    setError(null);
    startTransition(async () => {
      const updates = deliverables.map(d => ({
        id: d.id,
        due_date: scheduleDraft[d.id]?.trim() ? scheduleDraft[d.id].trim() : null,
      }));
      const res = await bulkUpdateDeliverableDeadlines(projectId, updates);
      if ('error' in res) {
        setError(res.error);
        toast.error(res.error);
      } else {
        setIsScheduleOpen(false);
        toast.success('Deliverable deadlines saved');
      }
    });
  };

  const startEdit = (item: ProjectDeliverable) => {
    setEditingId(item.id);
    setEditDraft({
      title: item.title,
      deliverable_type: item.deliverable_type || typeOptions[0] || 'Graphic Design',
      assignee_id: item.assignee_id ?? '',
      asset_url: item.asset_url ?? '',
      notes: item.notes ?? '',
    });
  };

  const handleSaveEdit = (id: number) => {
    setError(null);
    startTransition(async () => {
      const res = await updateDeliverable(id, projectId, {
        title: editDraft.title,
        deliverable_type: editDraft.deliverable_type,
        assignee_id: editDraft.assignee_id || null,
        asset_url: editDraft.asset_url || null,
        notes: editDraft.notes || null,
      });
      if ('error' in res) {
        setError(res.error);
        toast.error(res.error);
      } else {
        setEditingId(null);
        toast.success('Deliverable updated');
      }
    });
  };

  const handleDelete = (id: number, title: string) => {
    if (!window.confirm(`Delete deliverable "${title}"?`)) return;
    setError(null);
    startTransition(async () => {
      const res = await deleteDeliverable(id, projectId);
      if ('error' in res) {
        setError(res.error);
        toast.error(res.error);
      } else {
        toast.success('Deliverable removed');
      }
    });
  };

  const titlePlaceholder =
    projectCategory === 'Workshop'
      ? 'Add deliverable (e.g. Workshop Slide Deck, Handout, Certificate)…'
      : projectCategory === 'Event Documentation'
        ? 'Add deliverable (e.g. Opening Day Photo Set, Raw Footage Archive)…'
        : projectCategory === 'Podcast'
          ? 'Add deliverable (e.g. Episode Cover Art, Show Notes, IG Clip)…'
          : projectCategory === 'Social Media'
            ? 'Add deliverable (e.g. IG Carousel, Story Set, Post Copy)…'
            : 'Add deliverable (e.g. Event Poster, Course Card, Infographic)…';

  return (
    <>
      <FormSectionCard
        icon={<Layers className="h-4.5 w-4.5" />}
        title={
          projectCategory === 'Graphic Design'
            ? 'Design Deliverables'
            : `${categoryCfg.shortLabel} Deliverables`
        }
        description="Track individual assets with owners, asset links, deadlines, and client review status."
        accent="violet"
        badge={`${doneCount}/${deliverables.length} Done`}
        action={
          <div className="flex flex-wrap items-center gap-2">
            {showMineToggle && (
              <button
                type="button"
                onClick={() => setFilterMine(v => !v)}
                className={cn(
                  'inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 text-xs font-semibold transition-colors',
                  filterMine
                    ? 'border-violet-300 bg-violet-50 text-violet-800'
                    : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50',
                )}
              >
                My items ({myDeliverableCount})
              </button>
            )}
            {deliverables.length > 0 && (
              <button
                type="button"
                onClick={openScheduleModal}
                className={BRAND_GHOST_BUTTON_CLASS}
              >
                <CalendarClock className="h-3.5 w-3.5" />
                Schedule Deadlines
              </button>
            )}
          </div>
        }
      >
        {!tableAvailable ? (
          <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-4 text-xs text-amber-900">
            <p className="font-semibold">Deliverables table not initialized yet</p>
            <p className="mt-1 text-amber-800">
              Run <code className="rounded bg-amber-100 px-1 py-0.5 font-mono">db_schema_project_deliverables.sql</code>{' '}
              in the Supabase SQL Editor to enable per-item non-video deliverables with deadlines and owner credit.
            </p>
          </div>
        ) : (
          <>
            {error && (
              <div className="mb-4 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700">
                {error}
              </div>
            )}

            {/* 1-click seed from Graphic Design Brief */}
            {unseededBriefTypes.length > 0 && (
              <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-violet-200/90 bg-violet-50/60 px-4 py-3 text-xs text-violet-950">
                <div className="flex items-start gap-2">
                  <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-violet-600" />
                  <div>
                    <span className="font-semibold">
                      {unseededBriefTypes.length}{' '}
                      {unseededBriefTypes.length === 1 ? 'design type' : 'design types'} in the
                      brief
                    </span>{' '}
                    not added as deliverables yet:{' '}
                    <span className="text-violet-800">{unseededBriefTypes.join(', ')}</span>
                  </div>
                </div>
                <button
                  type="button"
                  disabled={isPending}
                  onClick={handleSeedFromBrief}
                  className="inline-flex h-8 shrink-0 cursor-pointer items-center gap-1.5 rounded-lg bg-violet-600 px-3 text-xs font-semibold text-white shadow-2xs transition-colors hover:bg-violet-700 disabled:opacity-60"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Create from brief
                </button>
              </div>
            )}

            {/* Quick-add composer on a distinct cool-slate tray so white inputs pop cleanly */}
            <form
              onSubmit={handleAdd}
              className="mb-5 overflow-hidden rounded-xl border border-slate-300/85 bg-slate-100/90 shadow-2xs"
            >
              <div className="flex items-center justify-between border-b border-slate-200/90 bg-slate-200/45 px-4 py-2">
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-600">
                  Add New Deliverable
                </span>
                <span className="text-[11px] text-slate-500">
                  Blank due date inherits project deadline
                </span>
              </div>

              <div className="space-y-3 p-4">
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="new-deliverable-title"
                      className="mb-1 block text-[11px] font-semibold uppercase tracking-wide text-slate-600"
                    >
                      Deliverable Title <span className="text-rose-500">*</span>
                    </label>
                    <input
                      id="new-deliverable-title"
                      type="text"
                      value={newTitle}
                      onChange={e => setNewTitle(e.target.value)}
                      placeholder={titlePlaceholder}
                      className={cn(
                        FIELD_INPUT_CLASS,
                        'h-10 border-slate-300 bg-white py-0 text-sm shadow-2xs',
                      )}
                      required
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="new-deliverable-type"
                      className="mb-1 block text-[11px] font-semibold uppercase tracking-wide text-slate-600"
                    >
                      Type
                    </label>
                    <select
                      id="new-deliverable-type"
                      value={newType}
                      onChange={e => setNewType(e.target.value)}
                      className={cn(
                        FIELD_INPUT_CLASS,
                        'h-10 border-slate-300 bg-white py-0 text-sm shadow-2xs',
                      )}
                    >
                      {typeOptions.map(t => (
                        <option key={t} value={t}>
                          {t}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <div>
                    <label
                      htmlFor="new-deliverable-owner"
                      className="mb-1 block text-[11px] font-semibold uppercase tracking-wide text-slate-600"
                    >
                      Owner
                    </label>
                    <select
                      id="new-deliverable-owner"
                      value={newAssigneeId}
                      onChange={e => setNewAssigneeId(e.target.value)}
                      className={cn(
                        FIELD_INPUT_CLASS,
                        'h-10 border-slate-300 bg-white py-0 text-sm shadow-2xs',
                      )}
                    >
                      <option value="">Unassigned</option>
                      {activeProfiles.map(p => (
                        <option key={p.id} value={p.id}>
                          {p.full_name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label
                      htmlFor="new-deliverable-due"
                      className="mb-1 block text-[11px] font-semibold uppercase tracking-wide text-slate-600"
                    >
                      Due Date
                    </label>
                    <input
                      id="new-deliverable-due"
                      type="date"
                      value={newDueDate}
                      onChange={e => setNewDueDate(e.target.value)}
                      title="Optional per-deliverable deadline (blank = inherit project deadline)"
                      className={cn(
                        FIELD_INPUT_CLASS,
                        'h-10 border-slate-300 bg-white px-3 py-0 text-sm shadow-2xs',
                      )}
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="new-deliverable-url"
                      className="mb-1 block text-[11px] font-semibold uppercase tracking-wide text-slate-600"
                    >
                      Asset Link <span className="font-normal normal-case text-slate-400">(optional)</span>
                    </label>
                    <input
                      id="new-deliverable-url"
                      type="url"
                      value={newAssetUrl}
                      onChange={e => setNewAssetUrl(e.target.value)}
                      placeholder="Figma, Canva, or Drive URL…"
                      className={cn(
                        FIELD_INPUT_CLASS,
                        'h-10 border-slate-300 bg-white py-0 text-sm shadow-2xs',
                      )}
                    />
                  </div>
                </div>

                <div className="flex justify-end border-t border-slate-200/80 pt-3">
                  <button
                    type="submit"
                    disabled={isPending || !newTitle.trim()}
                    className={cn(BRAND_BUTTON_CLASS, 'px-4 py-2 text-xs')}
                  >
                    <Plus className="h-3.5 w-3.5" />
                    {isPending ? 'Saving…' : 'Add Deliverable'}
                  </button>
                </div>
              </div>
            </form>

            {/* Deliverables list inside a cool-slate tray so white cards have clear separation */}
            {displayedDeliverables.length === 0 ? (
              <div className="flex flex-col items-center justify-center rounded-xl border-2 border-dashed border-slate-300/80 bg-slate-100/60 px-6 py-8 text-center">
                <Layers className="mb-2 h-6 w-6 text-slate-400" />
                <p className="text-sm font-semibold text-slate-800">
                  {filterMine ? 'No deliverables assigned to you' : 'No deliverables logged yet'}
                </p>
                <p className="mt-0.5 max-w-sm text-xs text-slate-500">
                  {filterMine
                    ? 'Switch off "My items" to view every deliverable in this project.'
                    : 'Break this project into trackable deliverables with their own owners, links, deadlines, and client review.'}
                </p>
              </div>
            ) : (
              <div className="space-y-2.5 rounded-xl border border-slate-200/95 bg-slate-100/80 p-2.5">
                {displayedDeliverables.map((item, idx) => {
                  const fullIdx = deliverables.findIndex(d => d.id === item.id);
                  const rowNum = String((fullIdx >= 0 ? fullIdx : idx) + 1).padStart(2, '0');
                  const assigneeName = item.assignee_id
                    ? profileNameById.get(item.assignee_id) ?? 'Unknown'
                    : null;
                  const deadline = deadlineFor(item, { due_date: projectDueDate });
                  const ownDeadline = hasOwnDeadline(item);
                  const isWaitingReview = item.status === 'Review';
                  const remaining =
                    item.status === 'Done' || isWaitingReview ? null : daysUntil(deadline);
                  const isOverdue = remaining != null && remaining < 0;
                  const hasRevision =
                    item.status === 'In Progress' && Boolean(item.revision_notes?.trim());

                  if (editingId === item.id) {
                    return (
                      <div
                        key={item.id}
                        className="overflow-hidden rounded-xl border-2 border-[var(--brand)]/55 bg-blue-50/75 shadow-md ring-2 ring-[var(--brand-ring)]/40"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-blue-200/80 bg-blue-100/75 px-4 py-2.5">
                          <div className="flex items-center gap-2 text-xs font-semibold text-[color:var(--brand-ink)]">
                            <Pencil className="h-3.5 w-3.5" />
                            <span>
                              Editing #{rowNum} · {item.title}
                            </span>
                          </div>
                          <div className="flex items-center gap-2">
                            {/* Live status switcher — updates immediately without needing Save Changes */}
                            <Popover
                              open={openStatusId === item.id}
                              onOpenChange={open => setOpenStatusId(open ? item.id : null)}
                            >
                              <PopoverTrigger asChild>
                                <button
                                  type="button"
                                  disabled={isPending}
                                  title="Change status immediately"
                                  className={cn(
                                    'inline-flex h-7 cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 text-xs font-semibold shadow-2xs transition-colors',
                                    STATUS_STYLE[item.status],
                                  )}
                                >
                                  <span>{item.status}</span>
                                  <ChevronDown className="h-3 w-3 opacity-70" />
                                </button>
                              </PopoverTrigger>
                              <PopoverContent align="end" className="w-44 p-1.5">
                                <div className="space-y-0.5">
                                  {STATUS_OPTIONS.map(opt => (
                                    <button
                                      key={opt.value}
                                      type="button"
                                      onClick={() => handleStatusPick(item, opt.value)}
                                      className={cn(
                                        'flex w-full cursor-pointer items-center gap-2 rounded-md px-2.5 py-1.5 text-left text-xs font-medium transition-colors',
                                        item.status === opt.value
                                          ? 'bg-slate-100 font-semibold text-slate-900'
                                          : 'text-slate-700 hover:bg-slate-50',
                                      )}
                                    >
                                      <span
                                        className={cn('h-2 w-2 rounded-full', opt.dot)}
                                        aria-hidden
                                      />
                                      <span>{opt.label}</span>
                                    </button>
                                  ))}
                                </div>
                              </PopoverContent>
                            </Popover>
                            <button
                              type="button"
                              onClick={() => setEditingId(null)}
                              aria-label="Close edit form"
                              className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-md text-slate-500 transition-colors hover:bg-white/80 hover:text-slate-800"
                            >
                              <X className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>

                        <div className="space-y-3.5 p-4">
                          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                            <div>
                              <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wide text-slate-600">
                                Deliverable Title <span className="text-rose-500">*</span>
                              </label>
                              <input
                                type="text"
                                value={editDraft.title}
                                onChange={e => setEditDraft(d => ({ ...d, title: e.target.value }))}
                                className={cn(
                                  FIELD_INPUT_CLASS,
                                  'h-10 border-slate-300 bg-white py-0 text-sm shadow-2xs',
                                )}
                                placeholder="Deliverable title"
                              />
                            </div>
                            <div>
                              <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wide text-slate-600">
                                Type
                              </label>
                              <select
                                value={editDraft.deliverable_type}
                                onChange={e =>
                                  setEditDraft(d => ({ ...d, deliverable_type: e.target.value }))
                                }
                                className={cn(
                                  FIELD_INPUT_CLASS,
                                  'h-10 border-slate-300 bg-white py-0 text-sm shadow-2xs',
                                )}
                              >
                                {typeOptions.map(t => (
                                  <option key={t} value={t}>
                                    {t}
                                  </option>
                                ))}
                              </select>
                            </div>
                          </div>

                          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                            <div>
                              <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wide text-slate-600">
                                Owner
                              </label>
                              <select
                                value={editDraft.assignee_id}
                                onChange={e =>
                                  setEditDraft(d => ({ ...d, assignee_id: e.target.value }))
                                }
                                className={cn(
                                  FIELD_INPUT_CLASS,
                                  'h-10 border-slate-300 bg-white py-0 text-sm shadow-2xs',
                                )}
                              >
                                <option value="">Unassigned</option>
                                {profiles.map(p => (
                                  <option key={p.id} value={p.id}>
                                    {p.full_name}
                                  </option>
                                ))}
                              </select>
                            </div>
                            <div>
                              <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wide text-slate-600">
                                Asset Link{' '}
                                <span className="font-normal normal-case text-slate-400">
                                  (optional)
                                </span>
                              </label>
                              <input
                                type="url"
                                value={editDraft.asset_url}
                                onChange={e =>
                                  setEditDraft(d => ({ ...d, asset_url: e.target.value }))
                                }
                                placeholder="Drive, Figma, or Canva URL"
                                className={cn(
                                  FIELD_INPUT_CLASS,
                                  'h-10 border-slate-300 bg-white py-0 text-sm shadow-2xs',
                                )}
                              />
                            </div>
                          </div>

                          <div>
                            <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wide text-slate-600">
                              Specs / Notes{' '}
                              <span className="font-normal normal-case text-slate-400">
                                (optional)
                              </span>
                            </label>
                            <textarea
                              rows={2}
                              value={editDraft.notes}
                              onChange={e => setEditDraft(d => ({ ...d, notes: e.target.value }))}
                              placeholder="Dimensions, copy details, or revision context…"
                              className={cn(
                                FIELD_INPUT_CLASS,
                                'border-slate-300 bg-white py-2 text-sm shadow-2xs',
                              )}
                            />
                          </div>
                        </div>

                        <div className="flex items-center justify-end gap-2 border-t border-blue-200/80 bg-white/80 px-4 py-2.5">
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={() => setEditingId(null)}
                            className="h-8 cursor-pointer border-slate-300 bg-white text-slate-700 hover:bg-slate-50"
                          >
                            <X className="mr-1 h-3.5 w-3.5" />
                            Cancel
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            disabled={isPending || !editDraft.title.trim()}
                            onClick={() => handleSaveEdit(item.id)}
                            className="h-8 cursor-pointer bg-[var(--brand)] px-4 text-white hover:bg-[var(--brand-hover)]"
                          >
                            Save Changes
                          </Button>
                        </div>
                      </div>
                    );
                  }

                  return (
                    <div
                      key={item.id}
                      className={cn(
                        'flex gap-3.5 rounded-xl border bg-white px-4 py-3.5 shadow-[0_1px_2px_rgba(15,23,42,0.05)] transition-all hover:border-slate-300 hover:shadow-xs',
                        hasRevision
                          ? 'border-amber-300 bg-amber-50/30'
                          : 'border-slate-300/80',
                      )}
                    >
                      {/* Left order rail (matches VideoList) */}
                      <div className="flex shrink-0 flex-col items-center justify-center gap-0.5 border-r border-slate-200/90 pr-3">
                        <span className="font-mono text-[11px] font-bold text-slate-500">
                          {rowNum}
                        </span>
                        {!filterMine && deliverables.length > 1 && (
                          <div className="flex flex-col">
                            <button
                              type="button"
                              disabled={isPending || fullIdx <= 0}
                              onClick={() => handleMove(item.id, 'up')}
                              title="Move up"
                              className="cursor-pointer rounded p-0.5 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700 disabled:cursor-not-allowed disabled:opacity-25"
                            >
                              <ArrowUp className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              disabled={isPending || fullIdx >= deliverables.length - 1}
                              onClick={() => handleMove(item.id, 'down')}
                              title="Move down"
                              className="cursor-pointer rounded p-0.5 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700 disabled:cursor-not-allowed disabled:opacity-25"
                            >
                              <ArrowDown className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        )}
                      </div>

                      {/* Main card content */}
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-col gap-2.5 sm:flex-row sm:items-start sm:justify-between">
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <p className="text-[14.5px] font-semibold text-slate-900 [overflow-wrap:anywhere]">
                                {item.title}
                              </p>
                              <span className="rounded-full border border-violet-200 bg-violet-50 px-2.5 py-0.5 text-[11px] font-semibold text-violet-700">
                                {item.deliverable_type}
                              </span>
                              {item.asset_url && (
                                <a
                                  href={item.asset_url}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-1 rounded-md border border-[var(--brand-border)] bg-[var(--brand-soft)] px-2 py-0.5 text-[11px] font-semibold text-[color:var(--brand-ink)] transition-colors hover:bg-blue-100/80"
                                  title="Open deliverable asset"
                                >
                                  Open asset
                                  <ExternalLink className="h-3 w-3" />
                                </a>
                              )}
                            </div>

                            <div className="mt-2 flex flex-wrap items-center gap-x-3.5 gap-y-1 text-xs text-slate-600">
                              <span className="inline-flex items-center gap-1.5">
                                <User className="h-3.5 w-3.5 text-slate-400" />
                                {assigneeName ?? (
                                  <span className="italic text-slate-400">Unassigned</span>
                                )}
                              </span>

                              <Popover
                                open={openDateId === item.id}
                                onOpenChange={open => {
                                  if (open) {
                                    setOpenDateId(item.id);
                                    setInlineDateVal(toDateInput(item.due_date));
                                  } else {
                                    setOpenDateId(null);
                                  }
                                }}
                              >
                                <PopoverTrigger asChild>
                                  <button
                                    type="button"
                                    className={cn(
                                      '-mx-1 inline-flex cursor-pointer items-center gap-1.5 rounded-md px-1.5 py-0.5 transition-colors hover:bg-slate-100',
                                      isOverdue
                                        ? 'font-semibold text-red-600'
                                        : isWaitingReview
                                          ? 'text-blue-700'
                                          : 'text-slate-600',
                                    )}
                                  >
                                    <Calendar className="h-3.5 w-3.5 text-slate-400" />
                                    {deadline ? (
                                      <>
                                        Due {formatDateShort(deadline)}
                                        {!ownDeadline && (
                                          <span className="text-slate-400">(project)</span>
                                        )}
                                        {isWaitingReview ? (
                                          <span className="font-medium text-blue-600">
                                            · in review
                                          </span>
                                        ) : remaining != null ? (
                                          <span
                                            className={cn(
                                              isOverdue
                                                ? 'text-red-600'
                                                : remaining <= 7
                                                  ? 'font-medium text-amber-700'
                                                  : 'text-slate-500',
                                            )}
                                          >
                                            · {deadlineLabel(remaining)}
                                          </span>
                                        ) : null}
                                      </>
                                    ) : (
                                      <span className="text-slate-400">Set due date</span>
                                    )}
                                  </button>
                                </PopoverTrigger>
                                <PopoverContent align="start" className="w-64 p-3">
                                  <div className="space-y-2.5">
                                    <div className="flex items-center justify-between">
                                      <span className="text-xs font-semibold text-slate-800">
                                        Deliverable deadline
                                      </span>
                                      {ownDeadline && (
                                        <button
                                          type="button"
                                          disabled={isPending}
                                          onClick={() => handleSaveInlineDate(item.id, null)}
                                          className="inline-flex cursor-pointer items-center gap-1 text-[11px] font-medium text-slate-500 hover:text-slate-900"
                                        >
                                          <RotateCcw className="h-3 w-3" />
                                          Inherit project
                                        </button>
                                      )}
                                    </div>
                                    <input
                                      type="date"
                                      value={inlineDateVal}
                                      onChange={e => setInlineDateVal(e.target.value)}
                                      className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-[var(--brand)] focus:outline-none"
                                    />
                                    <div className="flex justify-end">
                                      <Button
                                        size="sm"
                                        disabled={isPending}
                                        onClick={() =>
                                          handleSaveInlineDate(
                                            item.id,
                                            inlineDateVal.trim() ? inlineDateVal.trim() : null,
                                          )
                                        }
                                        className="h-7 bg-[var(--brand)] px-2.5 text-xs text-white hover:bg-[var(--brand-hover)]"
                                      >
                                        Save
                                      </Button>
                                    </div>
                                  </div>
                                </PopoverContent>
                              </Popover>

                              {item.delivered_at && (
                                <span className="inline-flex items-center gap-1 text-slate-500">
                                  <Send className="h-3 w-3 text-slate-400" />
                                  Delivered {formatDateShort(item.delivered_at)}
                                </span>
                              )}
                            </div>

                            {item.notes && (
                              <p className="mt-2 rounded-lg border border-slate-200/80 bg-slate-50 px-2.5 py-1.5 text-xs text-slate-600">
                                {item.notes}
                              </p>
                            )}
                          </div>

                          {/* Right actions: status popover + edit + delete */}
                          <div className="flex shrink-0 items-center gap-1.5">
                            <Popover
                              open={openStatusId === item.id}
                              onOpenChange={open => setOpenStatusId(open ? item.id : null)}
                            >
                              <PopoverTrigger asChild>
                                <button
                                  type="button"
                                  disabled={isPending}
                                  className={cn(
                                    'inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 text-xs font-semibold shadow-2xs transition-colors',
                                    STATUS_STYLE[item.status],
                                  )}
                                >
                                  <span>{item.status}</span>
                                  <ChevronDown className="h-3 w-3 opacity-70" />
                                </button>
                              </PopoverTrigger>
                              <PopoverContent align="end" className="w-44 p-1.5">
                                <div className="space-y-0.5">
                                  {STATUS_OPTIONS.map(opt => (
                                    <button
                                      key={opt.value}
                                      type="button"
                                      onClick={() => handleStatusPick(item, opt.value)}
                                      className={cn(
                                        'flex w-full cursor-pointer items-center gap-2 rounded-md px-2.5 py-1.5 text-left text-xs font-medium transition-colors',
                                        item.status === opt.value
                                          ? 'bg-slate-100 font-semibold text-slate-900'
                                          : 'text-slate-700 hover:bg-slate-50',
                                      )}
                                    >
                                      <span
                                        className={cn('h-2 w-2 rounded-full', opt.dot)}
                                        aria-hidden
                                      />
                                      <span>{opt.label}</span>
                                    </button>
                                  ))}
                                </div>
                              </PopoverContent>
                            </Popover>

                            <button
                              type="button"
                              onClick={() => startEdit(item)}
                              title="Edit deliverable"
                              className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-slate-300/80 bg-white text-slate-600 shadow-2xs transition-colors hover:border-[var(--brand-border)] hover:bg-[var(--brand-soft)] hover:text-[color:var(--brand-ink)]"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </button>

                            <button
                              type="button"
                              onClick={() => handleDelete(item.id, item.title)}
                              title="Delete deliverable"
                              className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-slate-300/80 bg-white text-slate-400 shadow-2xs transition-colors hover:border-red-200 hover:bg-red-50 hover:text-red-600"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>

                        {/* Client revision callout */}
                        {hasRevision && (
                          <div className="mt-3 flex items-start gap-2.5 rounded-lg border border-amber-200 bg-amber-50/90 px-3 py-2 text-xs text-amber-950">
                            <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-600" />
                            <div className="min-w-0 flex-1">
                              <p className="font-semibold">
                                Revision requested
                                {item.revision_author_name
                                  ? ` by ${item.revision_author_name}`
                                  : ''}
                              </p>
                              <p className="mt-0.5 whitespace-pre-wrap text-amber-900">
                                {item.revision_notes}
                              </p>
                            </div>
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </>
        )}
      </FormSectionCard>

      {/* Send to Review link prompt (optional — never blocks!) */}
      <Dialog open={reviewPrompt !== null} onOpenChange={open => !open && setReviewPrompt(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Send deliverable for client review</DialogTitle>
            <DialogDescription>{reviewPrompt?.item.title}</DialogDescription>
          </DialogHeader>
          <div className="space-y-3 py-1">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Asset preview link (Figma, Canva, Google Drive){' '}
                <span className="font-normal text-slate-400">(recommended)</span>
              </label>
              <input
                type="url"
                value={reviewPrompt?.assetUrl ?? ''}
                onChange={e =>
                  setReviewPrompt(prev => (prev ? { ...prev, assetUrl: e.target.value } : null))
                }
                placeholder="https://drive.google.com/…"
                className={cn(FIELD_INPUT_CLASS, 'bg-white py-2 text-sm')}
              />
              <p className="mt-1 text-[11px] text-slate-500">
                Adding a link lets the client open and review this deliverable directly from the
                feedback portal.
              </p>
            </div>
          </div>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setReviewPrompt(null)} disabled={isPending}>
              Cancel
            </Button>
            <Button
              disabled={isPending}
              onClick={() => {
                if (!reviewPrompt) return;
                const { item, targetStatus, assetUrl } = reviewPrompt;
                setReviewPrompt(null);
                commitStatusChange(item.id, targetStatus, assetUrl.trim() || undefined);
              }}
              className="bg-[var(--brand)] text-white hover:bg-[var(--brand-hover)]"
            >
              Move to Review
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Batch Schedule Deadlines modal */}
      <Dialog open={isScheduleOpen} onOpenChange={setIsScheduleOpen}>
        <DialogContent className="max-h-[82vh] max-w-xl overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Schedule Deliverable Deadlines</DialogTitle>
            <DialogDescription>
              Set custom deadlines per deliverable, or leave blank to inherit the project due date (
              {projectDueDate ? formatDateShort(projectDueDate) : 'none'}).
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2.5 py-2">
            {deliverables.map((d, i) => (
              <div
                key={d.id}
                className="flex flex-col gap-2 rounded-lg border border-slate-200/80 bg-slate-50/70 px-3 py-2 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium text-slate-900">
                    <span className="mr-1.5 font-mono text-xs text-slate-400">
                      {String(i + 1).padStart(2, '0')}
                    </span>
                    {d.title}
                  </p>
                  <p className="text-[11px] text-slate-500">{d.deliverable_type}</p>
                </div>
                <input
                  type="date"
                  value={scheduleDraft[d.id] ?? ''}
                  onChange={e =>
                    setScheduleDraft(prev => ({ ...prev, [d.id]: e.target.value }))
                  }
                  className="h-8 rounded-md border border-slate-300 bg-white px-2 text-xs text-slate-900 focus:border-[var(--brand)] focus:outline-none"
                />
              </div>
            ))}
          </div>
          <DialogFooter>
            <Button
              variant="ghost"
              onClick={() => setIsScheduleOpen(false)}
              disabled={isPending}
            >
              Cancel
            </Button>
            <Button
              disabled={isPending}
              onClick={handleSaveSchedule}
              className="bg-[var(--brand)] text-white hover:bg-[var(--brand-hover)]"
            >
              {isPending ? 'Saving…' : 'Save Deadlines'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
