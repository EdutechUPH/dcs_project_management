'use client';

import { useState, useTransition } from 'react';
import { Check, Loader2, Pencil, Trash2, X } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { deleteUniversityUnit, updateUniversityUnit } from './actions';

export function UniversityUnitRow({ item }: { item: { id: number; name: string } }) {
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(item.name);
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

  const handleDelete = () => {
    if (
      !confirm(
        `Remove "${item.name}" from University Units? Existing projects keep their saved unit name.`,
      )
    ) {
      return;
    }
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
      <li className="flex items-center gap-2 bg-slate-50/70 px-4 py-2.5">
        <Input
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
          className="h-8 text-sm"
          autoFocus
        />
        <Button
          type="button"
          size="sm"
          variant="ghost"
          disabled={isPending}
          onClick={handleSave}
          className="h-8 w-8 p-0 text-emerald-700 hover:bg-emerald-50"
          aria-label="Save name"
        >
          {isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}
        </Button>
        <Button
          type="button"
          size="sm"
          variant="ghost"
          disabled={isPending}
          onClick={() => {
            setName(item.name);
            setEditing(false);
          }}
          className="h-8 w-8 p-0 text-slate-500 hover:bg-slate-200/70"
          aria-label="Cancel"
        >
          <X className="h-4 w-4" />
        </Button>
      </li>
    );
  }

  return (
    <li className="flex items-center justify-between px-4 py-3 hover:bg-gray-50">
      <span className="text-sm font-medium text-gray-900">{item.name}</span>
      <div className="flex items-center gap-1">
        <Button
          type="button"
          variant="ghost"
          size="sm"
          disabled={isPending}
          onClick={() => setEditing(true)}
          className="h-8 w-8 p-0 text-gray-500 hover:bg-gray-100 hover:text-gray-900"
          aria-label={`Rename ${item.name}`}
        >
          <Pencil className="h-3.5 w-3.5" />
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          disabled={isPending}
          onClick={handleDelete}
          className="h-8 w-8 p-0 text-red-500 hover:bg-red-50 hover:text-red-700"
          aria-label={`Delete ${item.name}`}
        >
          {isPending ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <Trash2 className="h-3.5 w-3.5" />
          )}
        </Button>
      </div>
    </li>
  );
}
