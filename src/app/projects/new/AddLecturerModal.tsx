// src/app/projects/new/AddLecturerModal.tsx
'use client';

import { useRef, useState, useTransition } from 'react';
import { AlertTriangle, Check, CheckCircle2, Link2, Loader2, UserPlus } from 'lucide-react';
import { toast } from 'sonner';
import {
  addLecturer,
  linkLecturerToAffiliations,
  type DuplicateCandidate,
} from '@/app/admin/lecturers/actions';
import SubmitButton from '@/components/SubmitButton';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { cn } from '@/lib/utils';
import {
  BRAND_BUTTON_CLASS,
  FIELD_INPUT_CLASS,
  FieldLabel,
} from '@/components/projects/FormPrimitives';
import { type LecturerDirectoryItem } from '@/lib/types';

type AddLecturerModalProps = {
  faculties: { id: number; name: string }[];
  universityUnits?: { id: number; name: string }[];
  defaultFacultyId?: string;
  defaultUnitId?: string;
  entityMode?: 'lecturer' | 'contact';
  initialName?: string;
  onClose: () => void;
  /** Called with the newly created OR newly linked existing person so the caller can auto-select them. */
  onLecturerAdded: (lecturer?: LecturerDirectoryItem) => void;
};

export default function AddLecturerModal({
  faculties,
  universityUnits = [],
  defaultFacultyId,
  defaultUnitId,
  entityMode = 'lecturer',
  initialName = '',
  onClose,
  onLecturerAdded,
}: AddLecturerModalProps) {
  const formRef = useRef<HTMLFormElement>(null);
  const [name, setName] = useState(initialName);
  const [email, setEmail] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [emailConflict, setEmailConflict] = useState<DuplicateCandidate | null>(null);
  const [nameConflicts, setNameConflicts] = useState<DuplicateCandidate[] | null>(null);
  const [requireEmailForSameName, setRequireEmailForSameName] = useState(false);
  const [confirmDifferentPerson, setConfirmDifferentPerson] = useState(false);
  const [linkingId, setLinkingId] = useState<number | null>(null);
  const [isPending, startTransition] = useTransition();

  const [selectedFaculties, setSelectedFaculties] = useState<string[]>(
    defaultFacultyId ? [defaultFacultyId] : [],
  );
  const [selectedUnits, setSelectedUnits] = useState<string[]>(
    defaultUnitId ? [defaultUnitId] : [],
  );
  const [affiliationTab, setAffiliationTab] = useState<'faculties' | 'units'>(
    entityMode === 'contact' && universityUnits.length > 0 ? 'units' : 'faculties',
  );

  const facultyOptions = faculties.map(f => ({ value: f.id.toString(), label: f.name }));
  const unitOptions = universityUnits.map(u => ({ value: u.id.toString(), label: u.name }));

  const clearConflicts = () => {
    setError(null);
    setEmailConflict(null);
    setNameConflicts(null);
    setRequireEmailForSameName(false);
    setConfirmDifferentPerson(false);
  };

  const toggleFaculty = (value: string) => {
    setSelectedFaculties(prev =>
      prev.includes(value) ? prev.filter(id => id !== value) : [...prev, value],
    );
  };

  const toggleUnit = (value: string) => {
    setSelectedUnits(prev =>
      prev.includes(value) ? prev.filter(id => id !== value) : [...prev, value],
    );
  };

  const handleUseExisting = (candidate: DuplicateCandidate) => {
    setLinkingId(candidate.id);
    const facultyIds = selectedFaculties
      .map(id => parseInt(id, 10))
      .filter(n => Number.isFinite(n) && n > 0);
    const unitIds = selectedUnits
      .map(id => parseInt(id, 10))
      .filter(n => Number.isFinite(n) && n > 0);

    startTransition(async () => {
      const res = await linkLecturerToAffiliations(candidate.id, facultyIds, unitIds);
      setLinkingId(null);
      if (res.error || !res.data) {
        setError(res.error || 'Could not link existing record.');
        return;
      }
      toast.success(`Selected existing person ${res.data.name}`);
      onLecturerAdded(res.data);
      onClose();
    });
  };

  const handleSubmit = async (formData: FormData) => {
    selectedFaculties.forEach(id => {
      formData.append('faculty_ids', id);
    });
    selectedUnits.forEach(id => {
      formData.append('unit_ids', id);
    });
    if (confirmDifferentPerson) {
      formData.set('confirm_duplicate_name', '1');
    }

    startTransition(async () => {
      const result = await addLecturer(null, formData);
      if (result.emailConflict) {
        setEmailConflict(result.emailConflict);
        setNameConflicts(null);
        setError(result.error);
        return;
      }
      if (result.nameConflicts && result.nameConflicts.length > 0 && !result.data) {
        setNameConflicts(result.nameConflicts);
        setEmailConflict(null);
        setRequireEmailForSameName(Boolean(result.requireEmailForSameName));
        setError(result.error);
        return;
      }
      if (result.error) {
        setError(result.error);
        return;
      }

      clearConflicts();
      formRef.current?.reset();
      if (result.data) {
        toast.success(`Added ${result.data.name}`);
      }
      onLecturerAdded(result.data ?? undefined);
      onClose();
    });
  };

  const candidateAffiliations = (c: DuplicateCandidate) => {
    const tags = [...c.faculty_names, ...(c.unit_names ?? [])];
    return tags.length > 0 ? tags.join(', ') : 'No faculty or unit assigned';
  };

  const isContactMode = entityMode === 'contact';

  return (
    <Dialog open={true} onOpenChange={open => !open && onClose()}>
      <DialogContent className="gap-0 overflow-hidden rounded-2xl border border-slate-300/90 bg-white p-0 shadow-xl sm:max-w-[700px]">
        {/* Header matching FormSectionCard */}
        <DialogHeader className="border-b border-slate-200/80 bg-slate-50/80 px-6 py-5 text-left">
          <div className="flex items-start gap-3.5 pr-6">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[var(--brand-border)] bg-[var(--brand-soft)] text-[color:var(--brand)]">
              <UserPlus className="h-5 w-5" />
            </span>
            <div>
              <DialogTitle className="text-lg font-semibold tracking-tight text-slate-900">
                {isContactMode ? 'Add New Contact / Person' : 'Add New Lecturer'}
              </DialogTitle>
              <DialogDescription className="mt-0.5 text-sm text-slate-500">
                A person can belong to academic faculties, university units, or both. Existing matches are checked automatically.
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        <form ref={formRef} action={handleSubmit}>
          <div className="max-h-[68vh] space-y-5 overflow-y-auto px-6 py-5">
            {/* Name & Email side by side */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <FieldLabel htmlFor="new_lecturer_name" required>
                  Full Name
                </FieldLabel>
                <input
                  id="new_lecturer_name"
                  name="name"
                  required
                  value={name}
                  onChange={e => {
                    setName(e.target.value);
                    if (nameConflicts || emailConflict) clearConflicts();
                  }}
                  placeholder={isContactMode ? 'e.g. Jane Doe' : 'e.g. Dr. Jane Doe'}
                  className={cn(FIELD_INPUT_CLASS, 'mt-1.5')}
                  autoFocus
                />
              </div>

              <div>
                <FieldLabel
                  htmlFor="new_lecturer_email"
                  required={requireEmailForSameName}
                  hint={requireEmailForSameName ? '(required)' : '(recommended)'}
                >
                  Email
                </FieldLabel>
                <input
                  id="new_lecturer_email"
                  name="email"
                  type="email"
                  required={requireEmailForSameName}
                  value={email}
                  onChange={e => {
                    setEmail(e.target.value);
                    if (emailConflict) {
                      setEmailConflict(null);
                      setError(null);
                    }
                  }}
                  placeholder="jane@uph.edu"
                  className={cn(FIELD_INPUT_CLASS, 'mt-1.5')}
                />
              </div>
            </div>

            {/* Affiliations: Academic Faculties & University Units */}
            <div className="border-t border-slate-200/80 pt-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <FieldLabel hint="(can belong to both)">Affiliations</FieldLabel>

                {unitOptions.length > 0 ? (
                  <div className="inline-flex rounded-lg border border-slate-200 bg-slate-100/80 p-0.5 text-xs font-semibold">
                    <button
                      type="button"
                      onClick={() => setAffiliationTab('faculties')}
                      className={cn(
                        'cursor-pointer rounded-md px-3 py-1 transition-all',
                        affiliationTab === 'faculties'
                          ? 'bg-white text-[color:var(--brand-ink)] shadow-2xs ring-1 ring-slate-200'
                          : 'text-slate-600 hover:text-slate-900',
                      )}
                    >
                      Faculties ({selectedFaculties.length})
                    </button>
                    <button
                      type="button"
                      onClick={() => setAffiliationTab('units')}
                      className={cn(
                        'cursor-pointer rounded-md px-3 py-1 transition-all',
                        affiliationTab === 'units'
                          ? 'bg-white text-[color:var(--brand-ink)] shadow-2xs ring-1 ring-slate-200'
                          : 'text-slate-600 hover:text-slate-900',
                      )}
                    >
                      University Units ({selectedUnits.length})
                    </button>
                  </div>
                ) : (
                  <span className="rounded-full border border-slate-200 bg-slate-100 px-2.5 py-0.5 text-xs font-semibold tabular-nums text-slate-600">
                    {selectedFaculties.length} selected
                  </span>
                )}
              </div>

              {affiliationTab === 'faculties' ? (
                <div className="mt-2.5 flex max-h-64 flex-col gap-1.5 overflow-y-auto rounded-xl border border-slate-200/90 bg-slate-50/40 p-2.5">
                  {facultyOptions.map(faculty => {
                    const checked = selectedFaculties.includes(faculty.value);
                    return (
                      <button
                        key={faculty.value}
                        type="button"
                        onClick={() => toggleFaculty(faculty.value)}
                        aria-pressed={checked}
                        className={cn(
                          'flex w-full cursor-pointer items-center gap-2.5 rounded-xl border px-3.5 py-2.5 text-left text-sm font-medium transition-all',
                          checked
                            ? 'border-[var(--brand)] bg-[var(--brand-soft)] text-[color:var(--brand-ink)] shadow-2xs ring-1 ring-[var(--brand-ring)]'
                            : 'border-slate-200/90 bg-white text-slate-700 hover:border-slate-300 hover:text-slate-900',
                        )}
                      >
                        <span
                          className={cn(
                            'flex h-4.5 w-4.5 shrink-0 items-center justify-center rounded-[5px] border transition-colors',
                            checked
                              ? 'border-[var(--brand)] bg-[var(--brand)] text-white'
                              : 'border-slate-300 bg-white',
                          )}
                        >
                          {checked && <Check className="h-3 w-3" strokeWidth={3} />}
                        </span>
                        <span>{faculty.label}</span>
                      </button>
                    );
                  })}
                </div>
              ) : (
                <div className="mt-2.5 flex max-h-64 flex-col gap-1.5 overflow-y-auto rounded-xl border border-slate-200/90 bg-slate-50/40 p-2.5">
                  {unitOptions.map(unit => {
                    const checked = selectedUnits.includes(unit.value);
                    return (
                      <button
                        key={unit.value}
                        type="button"
                        onClick={() => toggleUnit(unit.value)}
                        aria-pressed={checked}
                        className={cn(
                          'flex w-full cursor-pointer items-center gap-2.5 rounded-xl border px-3.5 py-2.5 text-left text-sm font-medium transition-all',
                          checked
                            ? 'border-[var(--brand)] bg-[var(--brand-soft)] text-[color:var(--brand-ink)] shadow-2xs ring-1 ring-[var(--brand-ring)]'
                            : 'border-slate-200/90 bg-white text-slate-700 hover:border-slate-300 hover:text-slate-900',
                        )}
                      >
                        <span
                          className={cn(
                            'flex h-4.5 w-4.5 shrink-0 items-center justify-center rounded-[5px] border transition-colors',
                            checked
                              ? 'border-[var(--brand)] bg-[var(--brand)] text-white'
                              : 'border-slate-300 bg-white',
                          )}
                        >
                          {checked && <Check className="h-3 w-3" strokeWidth={3} />}
                        </span>
                        <span>{unit.label}</span>
                      </button>
                    );
                  })}
                </div>
              )}

              {selectedFaculties.length === 0 && selectedUnits.length === 0 && (
                <p className="mt-2 text-xs text-slate-400">
                  Selecting at least one faculty or university unit makes this person appear immediately under that group.
                </p>
              )}
            </div>

            {/* Hard email conflict: offer 1-click Use & Link */}
            {emailConflict && (
              <div className="space-y-3 rounded-xl border border-amber-300 bg-amber-50/90 p-4 text-sm">
                <div className="flex items-start gap-2.5 text-amber-900">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                  <div>
                    <p className="font-semibold">This email already belongs to an existing person</p>
                    <p className="mt-0.5 text-xs text-amber-800">
                      Use the existing record instead of creating a duplicate — any faculties or units checked above will be linked automatically.
                    </p>
                  </div>
                </div>
                <div className="flex items-center justify-between gap-3 rounded-lg border border-amber-200 bg-white p-3">
                  <div className="min-w-0">
                    <p className="truncate font-semibold text-slate-900">{emailConflict.name}</p>
                    <p className="truncate text-xs text-slate-500">
                      {emailConflict.email} · {candidateAffiliations(emailConflict)}
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={linkingId === emailConflict.id}
                    onClick={() => handleUseExisting(emailConflict)}
                    className={cn(BRAND_BUTTON_CLASS, 'shrink-0 px-3.5 py-2 text-xs')}
                  >
                    {linkingId === emailConflict.id ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Link2 className="h-3.5 w-3.5" />
                    )}
                    Use &amp; Link
                  </button>
                </div>
              </div>
            )}

            {/* Soft canonical-name conflict: "Did you mean...?" */}
            {nameConflicts && nameConflicts.length > 0 && (
              <div className="space-y-3 rounded-xl border border-amber-300 bg-amber-50/90 p-4 text-sm">
                <div className="flex items-start gap-2.5 text-amber-900">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                  <div>
                    <p className="font-semibold">Someone with a similar name already exists</p>
                    <p className="mt-0.5 text-xs text-amber-800">
                      Did you mean one of these? Pick them to avoid duplicates — their past projects stay untouched.
                    </p>
                  </div>
                </div>

                <div className="space-y-2">
                  {nameConflicts.map(candidate => (
                    <div
                      key={candidate.id}
                      className="flex items-center justify-between gap-3 rounded-lg border border-amber-200 bg-white p-3"
                    >
                      <div className="min-w-0">
                        <p className="truncate font-semibold text-slate-900">{candidate.name}</p>
                        <p className="truncate text-xs text-slate-500">
                          {candidate.email || 'No email'} · {candidateAffiliations(candidate)}
                        </p>
                      </div>
                      <button
                        type="button"
                        disabled={linkingId === candidate.id}
                        onClick={() => handleUseExisting(candidate)}
                        className={cn(BRAND_BUTTON_CLASS, 'shrink-0 px-3.5 py-2 text-xs')}
                      >
                        {linkingId === candidate.id ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <CheckCircle2 className="h-3.5 w-3.5" />
                        )}
                        Use &amp; Link
                      </button>
                    </div>
                  ))}
                </div>

                <label className="flex cursor-pointer items-start gap-2.5 rounded-lg border border-amber-200/80 bg-white/80 px-3 py-2.5 text-xs text-slate-700">
                  <input
                    type="checkbox"
                    checked={confirmDifferentPerson}
                    onChange={e => setConfirmDifferentPerson(e.target.checked)}
                    className="mt-0.5 h-4 w-4 rounded border-slate-300 accent-[var(--brand)]"
                  />
                  <span>
                    This is a <strong>different person</strong> — create a new record anyway
                    {requireEmailForSameName ? ' (distinct email required above).' : '.'}
                  </span>
                </label>
              </div>
            )}

            {error && !emailConflict && (
              <p className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700">
                {error}
              </p>
            )}
          </div>

          {/* Footer matching card style */}
          <DialogFooter className="border-t border-slate-200/80 bg-slate-50/80 px-6 py-4 sm:justify-end sm:space-x-2">
            <button
              type="button"
              onClick={onClose}
              className="cursor-pointer rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 transition-colors hover:bg-slate-100"
            >
              Cancel
            </button>
            <SubmitButton
              disabled={
                isPending ||
                Boolean(emailConflict) ||
                (Boolean(nameConflicts && nameConflicts.length > 0) && !confirmDifferentPerson)
              }
              className={cn(BRAND_BUTTON_CLASS, 'px-5 py-2 text-sm')}
              pendingText="Saving…"
            >
              {confirmDifferentPerson
                ? 'Create New Record'
                : isContactMode
                  ? 'Save Contact'
                  : 'Save Lecturer'}
            </SubmitButton>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
