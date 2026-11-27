'use client';

import { useState, useTransition } from 'react';
import { Check, Loader2, Pencil, Trash2, X } from 'lucide-react';
import { toast } from 'sonner';
import ConfirmationModal from '@/components/ConfirmationModal';
import { FIELD_INPUT_CLASS } from '@/components/projects/FormPrimitives';
import { cn } from '@/lib/utils';
import { deleteUniversityUnit, updateUniversityUnit } from './actions';

export function UniversityUnitRow({
  item,
  contactCount = 0,
  projectCount = 0,
}: {
  item: { id: number; name: string };
  contactCount?: number;
  projectCount?: number;
}) {
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(item.name);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [isPending, startTransition] = useTransition();

  const handleSave = () => {
    const trimmed = name.trim();
    if (!trimmed) {
      toast.error('Name cannot be empty.');
      return;
    }
    if (trimmed === item.name) {
      setEditing(false);
      return;
    }
    startTransition(async () => {
      const res = await updateUniversityUnit(item.id, trimmed);
      if (res?.error) {
        toast.error(res.error);
        return;
      }
      toast.success(`Renamed to "${trimmed}"`);
      setEditing(false);
    });
  };

  const handleConfirmDelete = () => {
    setShowDeleteConfirm(false);
    startTransition(async () => {
      const res = await deleteUniversityUnit(item.id);
      if (res?.error) {
        toast.error(res.error);
        return;
      }
      toast.success(`Removed "${item.name}"`);
    });
  };

  if (editing) {
    return (
      <li className="flex items-center gap-2 bg-[var(--brand-soft)]/60 px-4 py-2.5">
        <input
          value={name}
          onChange={e => setName(e.target.value)}
          onKeyDown={e => {
            if (e.key === 'Enter') {
              e.preventDefault();
              handleSave();
            } else if (e.key === 'Escape') {
              setName(item.name);
              setEditing(false);
            }
          }}
          disabled={isPending}
          className={cn(FIELD_INPUT_CLASS, 'h-9 bg-white py-1.5 text-sm')}
          autoFocus
        />
        <button
          type="button"
          disabled={isPending}
          onClick={handleSave}
          aria-label="Save name"
          className="inline-flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-lg bg-emerald-600 text-white hover:bg-emerald-700 disabled:opacity-50"
        >
          {isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}
        </button>
        <button
          type="button"
          disabled={isPending}
          onClick={() => {
            setName(item.name);
            setEditing(false);
          }}
          aria-label="Cancel"
          className="inline-flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-lg border border-slate-300 bg-white text-slate-500 hover:bg-slate-100"
        >
          <X className="h-4 w-4" />
        </button>
      </li>
    );
  }

  return (
    <>
      <li className="flex items-center justify-between gap-3 px-4 py-3 transition-colors hover:bg-slate-50/80">
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-semibold text-slate-900">{item.name}</p>
          <p className="mt-0.5 text-xs text-slate-500">
            {contactCount} {contactCount === 1 ? 'contact' : 'contacts'} · {projectCount}{' '}
            {projectCount === 1 ? 'project' : 'projects'}
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-1">
          <button
            type="button"
            disabled={isPending}
            onClick={() => setEditing(true)}
            aria-label={`Rename ${item.name}`}
            className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-[var(--brand-soft)] hover:text-[color:var(--brand-ink)]"
          >
            <Pencil className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            disabled={isPending}
            onClick={() => setShowDeleteConfirm(true)}
            aria-label={`Delete ${item.name}`}
            className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-red-50 hover:text-red-600"
          >
            {isPending ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Trash2 className="h-3.5 w-3.5" />
            )}
          </button>
        </div>
      </li>

      <ConfirmationModal
        isOpen={showDeleteConfirm}
        onClose={() => setShowDeleteConfirm(false)}
        onConfirm={handleConfirmDelete}
        title={`Remove "${item.name}"?`}
        variant="danger"
        confirmText="Remove Unit"
        description="Existing projects keep their saved unit name. Future project pickers will no longer list this unit."
      />
    </>
  );
}
