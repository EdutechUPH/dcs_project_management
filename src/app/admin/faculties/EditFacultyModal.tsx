'use client';

import { useState, useTransition } from 'react';
import { Loader2, Pencil } from 'lucide-react';
import { toast } from 'sonner';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import {
  BRAND_BUTTON_CLASS,
  FIELD_INPUT_CLASS,
  FieldLabel,
} from '@/components/projects/FormPrimitives';
import { cn } from '@/lib/utils';
import { updateFaculty } from './actions';

type Faculty = {
  id: number;
  name: string;
  short_name?: string | null;
};

export function EditFacultyModal({ faculty }: { faculty: Faculty }) {
  const [open, setOpen] = useState(false);
  const [isPending, startTransition] = useTransition();

  function handleSubmit(formData: FormData) {
    startTransition(async () => {
      const res = await updateFaculty(formData);
      if (res?.error) {
        toast.error(res.error);
        return;
      }
      toast.success('Faculty updated');
      setOpen(false);
    });
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <button
          type="button"
          aria-label={`Edit ${faculty.name}`}
          className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-[var(--brand-soft)] hover:text-[color:var(--brand-ink)]"
        >
          <Pencil className="h-3.5 w-3.5" />
        </button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-[480px] rounded-2xl border-slate-300/90 p-0 overflow-hidden">
        <DialogHeader className="border-b border-slate-200/80 bg-slate-50/80 px-6 py-4">
          <DialogTitle className="text-base font-semibold text-slate-900">Edit Faculty</DialogTitle>
          <DialogDescription className="text-sm text-slate-500">
            Update the faculty name or its chart short name.
          </DialogDescription>
        </DialogHeader>
        <form action={handleSubmit}>
          <input type="hidden" name="id" value={faculty.id} />
          <div className="space-y-4 px-6 py-5">
            <div>
              <FieldLabel htmlFor={`edit-fac-name-${faculty.id}`} required>
                Faculty Name
              </FieldLabel>
              <input
                id={`edit-fac-name-${faculty.id}`}
                name="name"
                defaultValue={faculty.name}
                required
                className={cn(FIELD_INPUT_CLASS, 'mt-1.5')}
              />
            </div>
            <div>
              <FieldLabel htmlFor={`edit-fac-short-${faculty.id}`} hint="(optional — for charts)">
                Short Name
              </FieldLabel>
              <input
                id={`edit-fac-short-${faculty.id}`}
                name="short_name"
                defaultValue={faculty.short_name || ''}
                placeholder="e.g. UPH-BS"
                className={cn(FIELD_INPUT_CLASS, 'mt-1.5')}
              />
            </div>
          </div>
          <DialogFooter className="border-t border-slate-200/80 bg-slate-50/80 px-6 py-3.5 gap-2">
            <button
              type="button"
              onClick={() => setOpen(false)}
              disabled={isPending}
              className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isPending}
              className={cn(BRAND_BUTTON_CLASS, 'px-4 py-2 text-sm')}
            >
              {isPending && <Loader2 className="h-4 w-4 animate-spin" />}
              {isPending ? 'Saving…' : 'Save Changes'}
            </button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
