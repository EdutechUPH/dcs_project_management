// src/app/projects/new/AddLecturerModal.tsx
'use client';

import { addLecturer } from '@/app/admin/lecturers/actions';
import SubmitButton from '@/components/SubmitButton';
import { useRef, useState, useTransition } from 'react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import {
  BRAND_BUTTON_CLASS,
  FIELD_INPUT_CLASS,
  FieldLabel,
} from '@/components/projects/FormPrimitives';

type AddLecturerModalProps = {
  faculties: { id: number; name: string }[];
  defaultFacultyId?: string;
  onClose: () => void;
  onLecturerAdded: () => void;
};

export default function AddLecturerModal({
  faculties,
  defaultFacultyId,
  onClose,
  onLecturerAdded,
}: AddLecturerModalProps) {
  const formRef = useRef<HTMLFormElement>(null);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const [selectedFaculties, setSelectedFaculties] = useState<string[]>(
    defaultFacultyId ? [defaultFacultyId] : [],
  );

  const facultyOptions = faculties.map(f => ({ value: f.id.toString(), label: f.name }));

  const handleSubmit = async (formData: FormData) => {
    selectedFaculties.forEach(id => {
      formData.append('faculty_ids', id);
    });

    startTransition(async () => {
      const result = await addLecturer({ error: null, data: null }, formData);
      if (result?.error) {
        setError(result.error);
      } else {
        setError(null);
        formRef.current?.reset();
        onLecturerAdded();
        onClose();
      }
    });
  };

  return (
    <Dialog open={true} onOpenChange={open => !open && onClose()}>
      <DialogContent className="sm:max-w-[440px]">
        <DialogHeader>
          <DialogTitle className="text-slate-900">Add New Lecturer</DialogTitle>
          <DialogDescription>
            Enter the lecturer&apos;s details and assign them to one or more faculties.
          </DialogDescription>
        </DialogHeader>
        <form ref={formRef} action={handleSubmit} className="space-y-4 py-1">
          <div>
            <FieldLabel htmlFor="name" required>
              Full Name
            </FieldLabel>
            <input
              id="name"
              name="name"
              required
              placeholder="e.g. Dr. Jane Doe"
              className={cn(FIELD_INPUT_CLASS, 'mt-1.5')}
            />
          </div>
          <div>
            <FieldLabel htmlFor="email" hint="(optional)">
              Email
            </FieldLabel>
            <input
              id="email"
              name="email"
              type="email"
              placeholder="jane@uph.edu"
              className={cn(FIELD_INPUT_CLASS, 'mt-1.5')}
            />
          </div>
          <div>
            <FieldLabel>Assign to Faculty</FieldLabel>
            <div className="mt-1.5 max-h-48 space-y-1.5 overflow-y-auto rounded-xl border border-slate-200 bg-slate-50/50 p-2.5">
              {facultyOptions.map(faculty => {
                const checked = selectedFaculties.includes(faculty.value);
                return (
                  <label
                    key={faculty.value}
                    htmlFor={`faculty-${faculty.value}`}
                    className={cn(
                      'flex cursor-pointer select-none items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm transition-colors',
                      checked
                        ? 'bg-[var(--brand-soft)] font-medium text-[color:var(--brand-ink)] ring-1 ring-[var(--brand-border)]'
                        : 'bg-white text-slate-700 hover:bg-slate-100/70',
                    )}
                  >
                    <input
                      type="checkbox"
                      id={`faculty-${faculty.value}`}
                      checked={checked}
                      onChange={e => {
                        if (e.target.checked) {
                          setSelectedFaculties([...selectedFaculties, faculty.value]);
                        } else {
                          setSelectedFaculties(
                            selectedFaculties.filter(id => id !== faculty.value),
                          );
                        }
                      }}
                      className="h-4 w-4 rounded border-slate-300 accent-[var(--brand)]"
                    />
                    <span>{faculty.label}</span>
                  </label>
                );
              })}
            </div>
            {selectedFaculties.length === 0 && (
              <p className="mt-1.5 text-xs text-slate-400">
                At least one faculty is recommended so the lecturer appears in this dropdown.
              </p>
            )}
          </div>
          {error && (
            <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700">
              {error}
            </p>
          )}

          <DialogFooter className="gap-2 pt-2">
            <Button type="button" variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <SubmitButton
              disabled={isPending}
              className={BRAND_BUTTON_CLASS}
              pendingText="Saving…"
            >
              Save Lecturer
            </SubmitButton>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
