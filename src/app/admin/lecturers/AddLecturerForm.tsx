// src/app/admin/lecturers/AddLecturerForm.tsx
'use client';

import { useActionState, useEffect, useRef, useState } from 'react';
import { AlertTriangle, UserPlus } from 'lucide-react';
import { toast } from 'sonner';
import { addLecturer, type AddLecturerState } from './actions';
import SubmitButton from '@/components/SubmitButton';
import {
  BRAND_BUTTON_CLASS,
  FIELD_INPUT_CLASS,
  FieldLabel,
  FormSectionCard,
} from '@/components/projects/FormPrimitives';
import { cn } from '@/lib/utils';

const initialState: AddLecturerState = {
  error: null,
  data: null,
};

export default function AddLecturerForm() {
  const [state, formAction] = useActionState(addLecturer, initialState);
  const formRef = useRef<HTMLFormElement>(null);
  const [confirmDifferentPerson, setConfirmDifferentPerson] = useState(false);

  useEffect(() => {
    if (state?.data) {
      toast.success(`Added ${state.data.name}`);
      formRef.current?.reset();
      setConfirmDifferentPerson(false);
    }
  }, [state]);

  const hasNameConflicts = Boolean(
    state?.nameConflicts && state.nameConflicts.length > 0 && !state.data,
  );
  const requireEmail = Boolean(state?.requireEmailForSameName);

  return (
    <FormSectionCard
      icon={<UserPlus className="h-4.5 w-4.5" />}
      title="Add Lecturer or Contact"
      description="We automatically check existing emails and similar names to prevent duplicates."
      accent="brand"
      compact
    >
      <form ref={formRef} action={formAction} className="space-y-4">
        {confirmDifferentPerson && (
          <input type="hidden" name="confirm_duplicate_name" value="1" />
        )}

        <div className="grid grid-cols-1 items-end gap-4 md:grid-cols-12">
          <div className="md:col-span-5">
            <FieldLabel htmlFor="name" required>
              Full Name
            </FieldLabel>
            <input
              type="text"
              name="name"
              id="name"
              onChange={() => setConfirmDifferentPerson(false)}
              placeholder="e.g. Dr. Jane Doe"
              className={cn(FIELD_INPUT_CLASS, 'mt-1.5')}
              required
            />
          </div>
          <div className="md:col-span-4">
            <FieldLabel
              htmlFor="email"
              required={requireEmail}
              hint={requireEmail ? undefined : '(recommended)'}
            >
              Email
            </FieldLabel>
            <input
              type="email"
              name="email"
              id="email"
              required={requireEmail}
              placeholder="jane@uph.edu"
              className={cn(FIELD_INPUT_CLASS, 'mt-1.5')}
            />
          </div>
          <div className="md:col-span-3">
            <SubmitButton
              disabled={hasNameConflicts && !confirmDifferentPerson}
              className={cn(BRAND_BUTTON_CLASS, 'h-11 w-full text-sm')}
              pendingText="Saving…"
            >
              {confirmDifferentPerson ? 'Create Record' : 'Add Contact'}
            </SubmitButton>
          </div>
        </div>

        {state?.emailConflict && (
          <div className="flex items-start gap-2.5 rounded-xl border border-amber-300 bg-amber-50 p-3.5 text-sm text-amber-950">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
            <div>
              <p className="font-semibold">
                This email already belongs to {state.emailConflict.name}.
              </p>
              <p className="mt-0.5 text-xs text-amber-900">
                Click &ldquo;Edit&rdquo; on their row below to update their faculties or university
                units instead of creating a duplicate.
              </p>
            </div>
          </div>
        )}

        {hasNameConflicts && (
          <div className="space-y-2.5 rounded-xl border border-amber-300 bg-amber-50 p-3.5 text-sm text-amber-950">
            <div className="flex items-start gap-2.5">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
              <div>
                <p className="font-semibold">
                  Someone with a matching or similar name already exists:
                </p>
                <ul className="mt-1 list-disc pl-5 text-xs text-amber-900">
                  {state?.nameConflicts?.map(c => (
                    <li key={c.id}>
                      <span className="font-semibold">{c.name}</span>
                      {c.email ? ` (${c.email})` : ' (no email)'}
                      {c.faculty_names.length > 0 ? ` · ${c.faculty_names.join(', ')}` : ''}
                      {(c.unit_names ?? []).length > 0 ? ` · ${c.unit_names.join(', ')}` : ''}
                    </li>
                  ))}
                </ul>
              </div>
            </div>
            <label className="flex cursor-pointer items-center gap-2 text-xs text-slate-800">
              <input
                type="checkbox"
                checked={confirmDifferentPerson}
                onChange={e => setConfirmDifferentPerson(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300 accent-[var(--brand)]"
              />
              <span>
                This is a <strong>different person</strong> — create a new record anyway
                {requireEmail ? ' (distinct email required).' : '.'}
              </span>
            </label>
          </div>
        )}

        {state?.error && !state.emailConflict && (
          <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700">
            {state.error}
          </p>
        )}
      </form>
    </FormSectionCard>
  );
}
