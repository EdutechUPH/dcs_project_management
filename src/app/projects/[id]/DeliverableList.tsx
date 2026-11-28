'use client';

import { useState, useTransition } from 'react';
import {
  Calendar,
  CheckCircle2,
  ExternalLink,
  Layers,
  Pencil,
  Plus,
  RotateCcw,
  Send,
  Trash2,
  User,
  X,
} from 'lucide-react';
import {
  BRAND_BUTTON_CLASS,
  FIELD_INPUT_CLASS,
  FormSectionCard,
} from '@/components/projects/FormPrimitives';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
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
  type DeliverableStatus,
  type Profile,
  type ProjectDeliverable,
} from '@/lib/types';
import { cn } from '@/lib/utils';
import { addDeliverable, deleteDeliverable, updateDeliverable } from './actions';

const DELIVERABLE_TYPES = [
  'Presentation Template',
  'e-Book / e-Module',
  'Flyer / Poster',
  'Infographic',
  'Website',
  'Newsletter',
  'Certificate',
  'Course Card',
  'Copywriting / Caption',
  'Event Photo Set',
  'Live Stream',
  'Other Graphic Design',
] as const;

const DELIVERABLE_STATUSES: DeliverableStatus[] = [
  'Requested',
  'In Progress',
  'Review',
  'Done',
];

const STATUS_STYLE: Record<DeliverableStatus, string> = {
  Requested: 'border-slate-200 bg-slate-100 text-slate-700',
  'In Progress': 'border-amber-200 bg-amber-50 text-amber-800',
  Review: 'border-blue-200 bg-blue-50 text-blue-700',
  Done: 'border-emerald-200 bg-emerald-50 text-emerald-700',
};

type Props = {
  projectId: number;
  projectDueDate?: string | null;
  deliverables: ProjectDeliverable[];
  profiles: Profile[];
  defaultAssigneeId?: string | null;
  tableAvailable: boolean;
};

export default function DeliverableList({
  projectId,
  projectDueDate,
  deliverables,
  profiles,
  defaultAssigneeId = null,
  tableAvailable,
}: Props) {
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  // Quick-add form state
  const [newTitle, setNewTitle] = useState('');
  const [newType, setNewType] = useState<string>(DELIVERABLE_TYPES[0]);
  const [newAssigneeId, setNewAssigneeId] = useState<string>(defaultAssigneeId ?? '');
  const [newDueDate, setNewDueDate] = useState<string>('');

  // Inline due-date popover state
  const [openDateId, setOpenDateId] = useState<number | null>(null);
  const [inlineDateVal, setInlineDateVal] = useState<string>('');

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
    deliverable_type: DELIVERABLE_TYPES[0],
    assignee_id: '',
    asset_url: '',
    notes: '',
  });

  const activeProfiles = profiles.filter(p => p.is_active !== false);
  const profileNameById = new Map(profiles.map(p => [p.id, p.full_name]));
  const doneCount = deliverables.filter(d => d.status === 'Done').length;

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
      });
      if ('error' in res) {
        setError(res.error);
      } else {
        setNewTitle('');
        setNewDueDate('');
      }
    });
  };

  const handleStatusChange = (id: number, status: DeliverableStatus) => {
    setError(null);
    startTransition(async () => {
      const res = await updateDeliverable(id, projectId, { status });
      if ('error' in res) setError(res.error);
    });
  };

  const handleSaveInlineDate = (id: number, dueDate: string | null) => {
    setError(null);
    startTransition(async () => {
      const res = await updateDeliverable(id, projectId, { due_date: dueDate });
      if ('error' in res) {
        setError(res.error);
      } else {
        setOpenDateId(null);
      }
    });
  };

  const startEdit = (item: ProjectDeliverable) => {
    setEditingId(item.id);
    setEditDraft({
      title: item.title,
      deliverable_type: item.deliverable_type || 'Graphic Design',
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
      if ('error' in res) setError(res.error);
      else setEditingId(null);
    });
  };

  const handleDelete = (id: number, title: string) => {
    if (!window.confirm(`Delete deliverable "${title}"?`)) return;
    setError(null);
    startTransition(async () => {
      const res = await deleteDeliverable(id, projectId);
      if ('error' in res) setError(res.error);
    });
  };

  return (
    <FormSectionCard
      icon={<Layers className="h-4.5 w-4.5" />}
      title="Deliverables"
      description="Track non-video assets (posters, thumbnails, slides, photos, copy) with individual deadlines and owners."
      accent="violet"
      badge={`${doneCount}/${deliverables.length} Done`}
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

          {/* Quick-add form */}
          <form
            onSubmit={handleAdd}
            className="mb-5 grid grid-cols-1 gap-2.5 rounded-xl border border-slate-200/90 bg-slate-50/80 p-3.5 sm:grid-cols-12"
          >
            <input
              type="text"
              value={newTitle}
              onChange={e => setNewTitle(e.target.value)}
              placeholder="Add deliverable (e.g. IG Carousel, Event Poster, Thumbnail)…"
              className={cn(FIELD_INPUT_CLASS, 'bg-white py-2 text-sm sm:col-span-5')}
              required
            />
            <select
              value={newType}
              onChange={e => setNewType(e.target.value)}
              aria-label="Deliverable type"
              className={cn(FIELD_INPUT_CLASS, 'bg-white py-2 text-sm sm:col-span-3')}
            >
              {DELIVERABLE_TYPES.map(t => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
            <select
              value={newAssigneeId}
              onChange={e => setNewAssigneeId(e.target.value)}
              aria-label="Assignee"
              className={cn(FIELD_INPUT_CLASS, 'bg-white py-2 text-sm sm:col-span-2')}
            >
              <option value="">Unassigned</option>
              {activeProfiles.map(p => (
                <option key={p.id} value={p.id}>
                  {p.full_name}
                </option>
              ))}
            </select>
            <input
              type="date"
              value={newDueDate}
              onChange={e => setNewDueDate(e.target.value)}
              aria-label="Due date"
              title="Optional per-deliverable deadline (blank = inherit project deadline)"
              className={cn(FIELD_INPUT_CLASS, 'bg-white px-2.5 py-2 text-xs sm:col-span-2')}
            />
            <div className="flex justify-end sm:col-span-12">
              <button
                type="submit"
                disabled={isPending || !newTitle.trim()}
                className={cn(BRAND_BUTTON_CLASS, 'px-3.5 py-1.5 text-xs')}
              >
                <Plus className="h-3.5 w-3.5" />
                {isPending ? 'Saving…' : 'Add Deliverable'}
              </button>
            </div>
          </form>

          {/* Deliverables list */}
          {deliverables.length === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-xl border-2 border-dashed border-slate-200 bg-slate-50/60 px-6 py-8 text-center">
              <Layers className="mb-2 h-6 w-6 text-slate-400" />
              <p className="text-sm font-semibold text-slate-800">No deliverables logged yet</p>
              <p className="mt-0.5 max-w-sm text-xs text-slate-500">
                Break design requests, workshop decks, or social packs into individual items with their own deadlines.
              </p>
            </div>
          ) : (
            <div className="space-y-2.5">
              {deliverables.map((item, idx) => {
                const assigneeName = item.assignee_id
                  ? profileNameById.get(item.assignee_id) ?? 'Unknown'
                  : null;
                const deadline = deadlineFor(item, { due_date: projectDueDate });
                const ownDeadline = hasOwnDeadline(item);
                const isWaitingReview = item.status === 'Review';
                const remaining =
                  item.status === 'Done' || isWaitingReview ? null : daysUntil(deadline);
                const isOverdue = remaining != null && remaining < 0;

                if (editingId === item.id) {
                  return (
                    <div
                      key={item.id}
                      className="space-y-3 rounded-xl border border-[var(--brand-border)] bg-white p-4 shadow-sm"
                    >
                      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                        <input
                          type="text"
                          value={editDraft.title}
                          onChange={e => setEditDraft(d => ({ ...d, title: e.target.value }))}
                          className={cn(FIELD_INPUT_CLASS, 'bg-white py-1.5 text-sm sm:col-span-2')}
                          placeholder="Deliverable title"
                        />
                        <select
                          value={editDraft.deliverable_type}
                          onChange={e =>
                            setEditDraft(d => ({ ...d, deliverable_type: e.target.value }))
                          }
                          className={cn(FIELD_INPUT_CLASS, 'bg-white py-1.5 text-sm')}
                        >
                          {DELIVERABLE_TYPES.map(t => (
                            <option key={t} value={t}>
                              {t}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                        <select
                          value={editDraft.assignee_id}
                          onChange={e => setEditDraft(d => ({ ...d, assignee_id: e.target.value }))}
                          className={cn(FIELD_INPUT_CLASS, 'bg-white py-1.5 text-sm')}
                        >
                          <option value="">Unassigned</option>
                          {profiles.map(p => (
                            <option key={p.id} value={p.id}>
                              {p.full_name}
                            </option>
                          ))}
                        </select>
                        <input
                          type="url"
                          value={editDraft.asset_url}
                          onChange={e => setEditDraft(d => ({ ...d, asset_url: e.target.value }))}
                          placeholder="Asset / Drive / Figma URL (optional)"
                          className={cn(FIELD_INPUT_CLASS, 'bg-white py-1.5 text-sm')}
                        />
                      </div>
                      <textarea
                        rows={2}
                        value={editDraft.notes}
                        onChange={e => setEditDraft(d => ({ ...d, notes: e.target.value }))}
                        placeholder="Specs or notes (optional)"
                        className={cn(FIELD_INPUT_CLASS, 'bg-white py-1.5 text-sm')}
                      />
                      <div className="flex justify-end gap-2">
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          onClick={() => setEditingId(null)}
                        >
                          <X className="mr-1 h-3.5 w-3.5" />
                          Cancel
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          disabled={isPending || !editDraft.title.trim()}
                          onClick={() => handleSaveEdit(item.id)}
                          className="bg-[var(--brand)] text-white hover:bg-[var(--brand-hover)]"
                        >
                          Save
                        </Button>
                      </div>
                    </div>
                  );
                }

                return (
                  <div
                    key={item.id}
                    className="flex flex-col gap-3 rounded-xl border border-slate-200/90 bg-white p-3.5 transition-all hover:border-slate-300 sm:flex-row sm:items-start sm:justify-between"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-[11px] font-semibold text-slate-400">
                          {String(idx + 1).padStart(2, '0')}
                        </span>
                        <p className="text-[14px] font-semibold text-slate-900 [overflow-wrap:anywhere]">
                          {item.title}
                        </p>
                        <span className="rounded-full border border-violet-200 bg-violet-50 px-2 py-0.25 text-[11px] font-medium text-violet-700">
                          {item.deliverable_type}
                        </span>
                        {item.asset_url && (
                          <a
                            href={item.asset_url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-xs font-medium text-[color:var(--brand)] hover:bg-[var(--brand-soft)]"
                            title="Open asset link"
                          >
                            <ExternalLink className="h-3.5 w-3.5" />
                          </a>
                        )}
                      </div>

                      <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600">
                        <span className="inline-flex items-center gap-1">
                          <User className="h-3.5 w-3.5 text-slate-400" />
                          {assigneeName ?? <span className="italic text-slate-400">Unassigned</span>}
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
                                '-mx-1 inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 transition-colors hover:bg-slate-100',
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
                                  {!ownDeadline && <span className="text-slate-400">(project)</span>}
                                  {isWaitingReview ? (
                                    <span className="font-medium text-blue-600">· in review</span>
                                  ) : remaining != null ? (
                                    <span
                                      className={cn(
                                        isOverdue
                                          ? 'text-red-600'
                                          : remaining <= 7
                                            ? 'font-medium text-amber-700'
                                            : 'text-slate-400',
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
                                    className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-500 hover:text-slate-900"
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

                        {item.status === 'Done' && (
                          <span className="inline-flex items-center gap-1 font-semibold text-emerald-700">
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            Done
                          </span>
                        )}
                      </div>

                      {item.notes && (
                        <p className="mt-1.5 text-xs text-slate-500">{item.notes}</p>
                      )}
                    </div>

                    {/* Right actions: status select + edit + delete */}
                    <div className="flex shrink-0 items-center gap-1.5">
                      <select
                        value={item.status}
                        disabled={isPending}
                        onChange={e =>
                          handleStatusChange(item.id, e.target.value as DeliverableStatus)
                        }
                        aria-label={`Status for ${item.title}`}
                        className={cn(
                          'rounded-lg border px-2.5 py-1 text-xs font-semibold transition-colors focus:outline-none',
                          STATUS_STYLE[item.status],
                        )}
                      >
                        {DELIVERABLE_STATUSES.map(st => (
                          <option key={st} value={st} className="bg-white text-slate-900">
                            {st}
                          </option>
                        ))}
                      </select>

                      <button
                        type="button"
                        onClick={() => startEdit(item)}
                        title="Edit deliverable"
                        className="inline-flex items-center justify-center rounded-lg border border-slate-200 bg-white p-1.5 text-slate-500 transition-colors hover:border-[var(--brand-border)] hover:bg-[var(--brand-soft)] hover:text-[color:var(--brand-ink)]"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>

                      <button
                        type="button"
                        onClick={() => handleDelete(item.id, item.title)}
                        title="Delete deliverable"
                        className="inline-flex items-center justify-center rounded-lg border border-slate-200 bg-white p-1.5 text-slate-400 transition-colors hover:border-red-200 hover:bg-red-50 hover:text-red-600"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </>
      )}
    </FormSectionCard>
  );
}
