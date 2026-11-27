// src/app/admin/faculties/FacultyManager.tsx
'use client';

import { useMemo, useRef, useState, useTransition } from 'react';
import {
  ArrowRightLeft,
  ChevronDown,
  ChevronRight,
  ChevronsDownUp,
  ChevronsUpDown,
  GraduationCap,
  Info,
  Loader2,
  Plus,
  School,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { toast } from 'sonner';
import { addFaculty, deleteFaculty } from './actions';
import { addProdi, deleteProdi, updateProdi } from '@/app/admin/prodi/actions';
import { EditFacultyModal } from './EditFacultyModal';
import ConfirmationModal from '@/components/ConfirmationModal';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { SearchableSelect } from '@/components/ui/searchable-select';
import {
  BRAND_BUTTON_CLASS,
  FIELD_INPUT_CLASS,
  FieldLabel,
  FormSectionCard,
} from '@/components/projects/FormPrimitives';
import { cn } from '@/lib/utils';

export type NestedProdiItem = {
  id: number;
  name: string;
  faculty_id: number;
  projectCount: number;
};

export type FacultyTreeItem = {
  id: number;
  name: string;
  short_name?: string | null;
  projectCount: number;
  programs: NestedProdiItem[];
};

export function FacultyManager({ faculties }: { faculties: FacultyTreeItem[] }) {
  const [query, setQuery] = useState('');
  const [expandedIds, setExpandedIds] = useState<Set<number>>(() => new Set());
  const [newProdiDrafts, setNewProdiDrafts] = useState<Record<number, string>>({});

  // Add Faculty modal
  const [showAddFaculty, setShowAddFaculty] = useState(false);
  const addFacultyFormRef = useRef<HTMLFormElement>(null);

  // Edit / Move Study Program modal
  const [editProdiTarget, setEditProdiTarget] = useState<{
    program: NestedProdiItem;
    originFacultyName: string;
  } | null>(null);
  const [editProdiName, setEditProdiName] = useState('');
  const [editProdiFacultyId, setEditProdiFacultyId] = useState('');

  // Delete confirmation modals
  const [deleteFacultyTarget, setDeleteFacultyTarget] = useState<FacultyTreeItem | null>(null);
  const [deleteProdiTarget, setDeleteProdiTarget] = useState<NestedProdiItem | null>(null);

  const [isMutating, startTransition] = useTransition();

  const totalPrograms = useMemo(
    () => faculties.reduce((sum, f) => sum + f.programs.length, 0),
    [faculties],
  );

  const facultyOptions = useMemo(
    () =>
      faculties.map(f => ({
        value: String(f.id),
        label: f.name,
        badge: f.short_name || undefined,
      })),
    [faculties],
  );

  const trimmedQuery = query.trim().toLowerCase();

  const visibleFaculties = useMemo(() => {
    if (!trimmedQuery) {
      return faculties.map(f => ({
        faculty: f,
        matchingPrograms: f.programs,
        facultyMatchesDirectly: false,
      }));
    }

    return faculties
      .map(f => {
        const facultyMatchesDirectly =
          f.name.toLowerCase().includes(trimmedQuery) ||
          Boolean(f.short_name && f.short_name.toLowerCase().includes(trimmedQuery));
        const matchingPrograms = facultyMatchesDirectly
          ? f.programs
          : f.programs.filter(p => p.name.toLowerCase().includes(trimmedQuery));
        return {
          faculty: f,
          matchingPrograms,
          facultyMatchesDirectly,
        };
      })
      .filter(entry => entry.facultyMatchesDirectly || entry.matchingPrograms.length > 0);
  }, [faculties, trimmedQuery]);

  const allExpanded =
    faculties.length > 0 && faculties.every(f => expandedIds.has(f.id));

  const toggleExpand = (id: number) => {
    setExpandedIds(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleExpandAll = () => {
    if (allExpanded) {
      setExpandedIds(new Set());
    } else {
      setExpandedIds(new Set(faculties.map(f => f.id)));
    }
  };

  const handleAddFaculty = (formData: FormData) => {
    startTransition(async () => {
      const res = await addFaculty(formData);
      if (res?.error) {
        toast.error(res.error);
        return;
      }
      toast.success('Faculty added');
      addFacultyFormRef.current?.reset();
      setShowAddFaculty(false);
    });
  };

  const handleConfirmDeleteFaculty = () => {
    if (!deleteFacultyTarget) return;
    const target = deleteFacultyTarget;
    setDeleteFacultyTarget(null);
    const fd = new FormData();
    fd.append('id', String(target.id));
    startTransition(async () => {
      const res = await deleteFaculty(fd);
      if (res?.error) {
        toast.error(res.error);
        return;
      }
      toast.success(`Removed "${target.name}"`);
    });
  };

  const handleAddProdi = (facultyId: number, e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const name = (newProdiDrafts[facultyId] ?? '').trim();
    if (!name) return;

    const fd = new FormData();
    fd.append('name', name);
    fd.append('faculty_id', String(facultyId));
    startTransition(async () => {
      const res = await addProdi(fd);
      if (res?.error) {
        toast.error(res.error);
        return;
      }
      toast.success(`Added "${name}"`);
      setNewProdiDrafts(prev => ({ ...prev, [facultyId]: '' }));
    });
  };

  const openEditProdi = (program: NestedProdiItem, originFacultyName: string) => {
    setEditProdiTarget({ program, originFacultyName });
    setEditProdiName(program.name);
    setEditProdiFacultyId(String(program.faculty_id));
  };

  const handleSaveProdi = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!editProdiTarget || !editProdiFacultyId) return;

    const fd = new FormData();
    fd.append('id', String(editProdiTarget.program.id));
    fd.append('name', editProdiName);
    fd.append('faculty_id', editProdiFacultyId);

    const movedFaculty = String(editProdiTarget.program.faculty_id) !== editProdiFacultyId;
    const targetFacultyName = faculties.find(f => String(f.id) === editProdiFacultyId)?.name;

    startTransition(async () => {
      const res = await updateProdi(fd);
      if (res?.error) {
        toast.error(res.error);
        return;
      }
      toast.success(
        movedFaculty && targetFacultyName
          ? `Moved "${editProdiName.trim()}" to ${targetFacultyName}`
          : 'Study program updated',
      );
      if (movedFaculty) {
        const nextFacId = parseInt(editProdiFacultyId, 10);
        if (Number.isFinite(nextFacId)) {
          setExpandedIds(prev => new Set(prev).add(nextFacId));
        }
      }
      setEditProdiTarget(null);
    });
  };

  const handleConfirmDeleteProdi = () => {
    if (!deleteProdiTarget) return;
    const target = deleteProdiTarget;
    setDeleteProdiTarget(null);
    const fd = new FormData();
    fd.append('id', String(target.id));
    startTransition(async () => {
      const res = await deleteProdi(fd);
      if (res?.error) {
        toast.error(res.error);
        return;
      }
      toast.success(`Removed "${target.name}"`);
    });
  };

  const movedDestinationName =
    editProdiTarget && String(editProdiTarget.program.faculty_id) !== editProdiFacultyId
      ? faculties.find(f => String(f.id) === editProdiFacultyId)?.name ?? null
      : null;

  return (
    <>
      <FormSectionCard
        icon={<School className="h-4.5 w-4.5" />}
        title="Faculties & Study Programs"
        description="Expand any faculty to add, rename, or move study programs (Prodi) between faculties."
        accent="violet"
        badge={`${faculties.length} faculties · ${totalPrograms} programs`}
        action={
          <button
            type="button"
            onClick={() => setShowAddFaculty(true)}
            className={cn(BRAND_BUTTON_CLASS, 'px-3.5 py-2 text-xs sm:text-sm')}
          >
            <Plus className="h-4 w-4" />
            Add Faculty
          </button>
        }
        compact
      >
        {/* Search + Expand/Collapse toolbar */}
        <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={query}
              onChange={e => setQuery(e.target.value)}
              placeholder="Search faculties, short names, or study programs…"
              className={cn(FIELD_INPUT_CLASS, 'h-10 py-2 pl-10 pr-9 text-sm')}
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                aria-label="Clear search"
                className="absolute right-3 top-1/2 -translate-y-1/2 rounded p-0.5 text-slate-400 hover:text-slate-700"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          {!trimmedQuery && faculties.length > 0 && (
            <button
              type="button"
              onClick={toggleExpandAll}
              className="inline-flex h-10 shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 text-xs font-semibold text-slate-700 shadow-2xs transition-colors hover:bg-slate-50"
            >
              {allExpanded ? (
                <>
                  <ChevronsDownUp className="h-4 w-4 text-slate-500" />
                  Collapse All
                </>
              ) : (
                <>
                  <ChevronsUpDown className="h-4 w-4 text-slate-500" />
                  Expand All
                </>
              )}
            </button>
          )}
        </div>

        {/* Tree */}
        {visibleFaculties.length === 0 ? (
          <div className="rounded-xl border-2 border-dashed border-slate-200 bg-slate-50/70 px-4 py-10 text-center text-sm text-slate-500">
            {query
              ? `No faculties or study programs match "${query}".`
              : 'No faculties configured yet. Click "Add Faculty" above to get started.'}
          </div>
        ) : (
          <div className="space-y-2.5">
            {visibleFaculties.map(({ faculty, matchingPrograms }) => {
              const isExpanded = Boolean(trimmedQuery) || expandedIds.has(faculty.id);
              const draft = newProdiDrafts[faculty.id] ?? '';

              return (
                <div
                  key={faculty.id}
                  className={cn(
                    'overflow-hidden rounded-xl border bg-white transition-colors',
                    isExpanded ? 'border-slate-300/90 shadow-2xs' : 'border-slate-200/90',
                  )}
                >
                  {/* Faculty Header Row */}
                  <div className="flex items-center justify-between gap-3 px-4 py-3 hover:bg-slate-50/80">
                    <button
                      type="button"
                      onClick={() => toggleExpand(faculty.id)}
                      aria-expanded={isExpanded}
                      className="flex min-w-0 flex-1 cursor-pointer items-center gap-3 text-left"
                    >
                      <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-slate-400">
                        {isExpanded ? (
                          <ChevronDown className="h-4 w-4 text-slate-700" />
                        ) : (
                          <ChevronRight className="h-4 w-4" />
                        )}
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-semibold text-slate-900">
                            {faculty.name}
                          </span>
                          {faculty.short_name && (
                            <span className="rounded-md border border-violet-200 bg-violet-50 px-1.5 py-0.5 text-[11px] font-semibold text-violet-700">
                              {faculty.short_name}
                            </span>
                          )}
                        </div>
                        <p className="mt-0.5 text-xs text-slate-500">
                          {faculty.programs.length}{' '}
                          {faculty.programs.length === 1 ? 'program' : 'programs'} ·{' '}
                          {faculty.projectCount}{' '}
                          {faculty.projectCount === 1 ? 'project' : 'projects'}
                        </p>
                      </div>
                    </button>

                    <div className="flex shrink-0 items-center gap-1">
                      <EditFacultyModal faculty={faculty} />
                      <button
                        type="button"
                        disabled={isMutating}
                        onClick={() => setDeleteFacultyTarget(faculty)}
                        aria-label={`Delete ${faculty.name}`}
                        className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-red-50 hover:text-red-600 disabled:opacity-50"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>

                  {/* Expanded Study Programs Branch */}
                  {isExpanded && (
                    <div className="border-t border-slate-200/80 bg-slate-50/50 px-4 py-3.5 sm:pl-12">
                      <div className="border-l-2 border-slate-200 pl-4">
                        {matchingPrograms.length === 0 ? (
                          <p className="py-1.5 text-xs italic text-slate-400">
                            No study programs under this faculty yet.
                          </p>
                        ) : (
                          <ul className="divide-y divide-slate-200/70 overflow-hidden rounded-xl border border-slate-200/80 bg-white">
                            {matchingPrograms.map(program => (
                              <li
                                key={program.id}
                                className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 transition-colors hover:bg-slate-50/70"
                              >
                                <div className="flex min-w-0 flex-1 items-center gap-2.5">
                                  <GraduationCap className="h-4 w-4 shrink-0 text-slate-400" />
                                  <span className="text-sm font-medium text-slate-800">
                                    {program.name}
                                  </span>
                                  <span className="shrink-0 rounded-full border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] font-medium text-slate-500">
                                    {program.projectCount}{' '}
                                    {program.projectCount === 1 ? 'project' : 'projects'}
                                  </span>
                                </div>

                                <div className="flex shrink-0 items-center gap-1">
                                  <button
                                    type="button"
                                    onClick={() => openEditProdi(program, faculty.name)}
                                    className="inline-flex h-7 cursor-pointer items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-semibold text-slate-600 transition-colors hover:border-[var(--brand-border)] hover:bg-[var(--brand-soft)] hover:text-[color:var(--brand-ink)]"
                                  >
                                    <ArrowRightLeft className="h-3 w-3" />
                                    Edit / Move
                                  </button>
                                  <button
                                    type="button"
                                    disabled={isMutating}
                                    onClick={() => setDeleteProdiTarget(program)}
                                    aria-label={`Delete ${program.name}`}
                                    className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-red-50 hover:text-red-600 disabled:opacity-50"
                                  >
                                    <Trash2 className="h-3.5 w-3.5" />
                                  </button>
                                </div>
                              </li>
                            ))}
                          </ul>
                        )}

                        {/* Quick inline Add Program inside this faculty */}
                        <form
                          onSubmit={e => handleAddProdi(faculty.id, e)}
                          className="mt-3 flex flex-col gap-2 sm:flex-row sm:items-center"
                        >
                          <input
                            type="text"
                            value={draft}
                            onChange={e =>
                              setNewProdiDrafts(prev => ({
                                ...prev,
                                [faculty.id]: e.target.value,
                              }))
                            }
                            placeholder={`Add study program to ${faculty.short_name || faculty.name}…`}
                            disabled={isMutating}
                            className={cn(FIELD_INPUT_CLASS, 'h-9 flex-1 bg-white py-1.5 text-sm')}
                          />
                          <button
                            type="submit"
                            disabled={isMutating || !draft.trim()}
                            className="inline-flex h-9 shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-[var(--brand-border)] bg-[var(--brand-soft)] px-3.5 text-xs font-semibold text-[color:var(--brand-ink)] transition-colors hover:bg-[var(--brand-muted)] disabled:cursor-not-allowed disabled:opacity-50"
                          >
                            <Plus className="h-3.5 w-3.5" />
                            Add Program
                          </button>
                        </form>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </FormSectionCard>

      {/* Add Faculty Modal */}
      <Dialog open={showAddFaculty} onOpenChange={setShowAddFaculty}>
        <DialogContent className="overflow-hidden rounded-2xl border-slate-300/90 p-0 sm:max-w-[480px]">
          <DialogHeader className="border-b border-slate-200/80 bg-slate-50/80 px-6 py-4">
            <DialogTitle className="text-base font-semibold text-slate-900">
              Add New Faculty
            </DialogTitle>
            <DialogDescription className="text-sm text-slate-500">
              Create a new academic faculty. Once added, expand it to add or move study programs
              under it.
            </DialogDescription>
          </DialogHeader>
          <form ref={addFacultyFormRef} action={handleAddFaculty}>
            <div className="space-y-4 px-6 py-5">
              <div>
                <FieldLabel htmlFor="modal-new-faculty-name" required>
                  Faculty Name
                </FieldLabel>
                <input
                  id="modal-new-faculty-name"
                  name="name"
                  placeholder="e.g. Business School"
                  required
                  disabled={isMutating}
                  className={cn(FIELD_INPUT_CLASS, 'mt-1.5')}
                  autoFocus
                />
              </div>
              <div>
                <FieldLabel htmlFor="modal-new-faculty-short" hint="(optional — for charts)">
                  Short Name
                </FieldLabel>
                <input
                  id="modal-new-faculty-short"
                  name="short_name"
                  placeholder="e.g. UPH-BS"
                  disabled={isMutating}
                  className={cn(FIELD_INPUT_CLASS, 'mt-1.5')}
                />
              </div>
            </div>
            <DialogFooter className="gap-2 border-t border-slate-200/80 bg-slate-50/80 px-6 py-3.5">
              <button
                type="button"
                onClick={() => setShowAddFaculty(false)}
                disabled={isMutating}
                className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isMutating}
                className={cn(BRAND_BUTTON_CLASS, 'px-4 py-2 text-sm')}
              >
                {isMutating && <Loader2 className="h-4 w-4 animate-spin" />}
                {isMutating ? 'Adding…' : 'Add Faculty'}
              </button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Edit / Move Study Program Modal */}
      <Dialog
        open={Boolean(editProdiTarget)}
        onOpenChange={open => {
          if (!open) setEditProdiTarget(null);
        }}
      >
        <DialogContent className="overflow-hidden rounded-2xl border-slate-300/90 p-0 sm:max-w-[500px]">
          <DialogHeader className="border-b border-slate-200/80 bg-slate-50/80 px-6 py-4">
            <DialogTitle className="text-base font-semibold text-slate-900">
              Edit or Move Study Program
            </DialogTitle>
            <DialogDescription className="text-sm text-slate-500">
              Rename this study program or move it under a different academic faculty.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleSaveProdi}>
            <div className="space-y-4 px-6 py-5">
              <div>
                <FieldLabel htmlFor="modal-edit-prodi-name" required>
                  Program Name
                </FieldLabel>
                <input
                  id="modal-edit-prodi-name"
                  type="text"
                  value={editProdiName}
                  onChange={e => setEditProdiName(e.target.value)}
                  required
                  disabled={isMutating}
                  className={cn(FIELD_INPUT_CLASS, 'mt-1.5')}
                />
              </div>

              <div>
                <FieldLabel htmlFor="modal-edit-prodi-faculty" required>
                  Academic Faculty
                </FieldLabel>
                <SearchableSelect
                  id="modal-edit-prodi-faculty"
                  value={editProdiFacultyId}
                  onChange={setEditProdiFacultyId}
                  options={facultyOptions}
                  placeholder="Select faculty…"
                  searchPlaceholder="Search faculties…"
                  className="mt-1.5"
                />
              </div>

              {movedDestinationName && editProdiTarget && (
                <div className="flex items-start gap-2.5 rounded-xl border border-[var(--brand-border)] bg-[var(--brand-soft)] px-3.5 py-2.5 text-xs text-[color:var(--brand-ink)]">
                  <Info className="mt-0.5 h-4 w-4 shrink-0 text-[color:var(--brand)]" />
                  <p>
                    <strong>Forward-only move:</strong> future projects under{' '}
                    <strong>{movedDestinationName}</strong> will list this program. Past projects
                    remain credited to <strong>{editProdiTarget.originFacultyName}</strong> in
                    Analytics and Reports.
                  </p>
                </div>
              )}
            </div>

            <DialogFooter className="gap-2 border-t border-slate-200/80 bg-slate-50/80 px-6 py-3.5">
              <button
                type="button"
                disabled={isMutating}
                onClick={() => setEditProdiTarget(null)}
                className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isMutating || !editProdiName.trim() || !editProdiFacultyId}
                className={cn(BRAND_BUTTON_CLASS, 'px-4 py-2 text-sm')}
              >
                {isMutating && <Loader2 className="h-4 w-4 animate-spin" />}
                {movedDestinationName ? 'Save & Move Program' : 'Save Changes'}
              </button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Delete Faculty Confirmation */}
      <ConfirmationModal
        isOpen={Boolean(deleteFacultyTarget)}
        onClose={() => setDeleteFacultyTarget(null)}
        onConfirm={handleConfirmDeleteFaculty}
        title={`Delete "${deleteFacultyTarget?.name ?? ''}"?`}
        variant="danger"
        confirmText="Delete Faculty"
        description={
          deleteFacultyTarget &&
          (deleteFacultyTarget.programs.length > 0 || deleteFacultyTarget.projectCount > 0)
            ? `This faculty currently has ${deleteFacultyTarget.programs.length} study program(s) and ${deleteFacultyTarget.projectCount} project(s). Move or remove linked study programs first; deletion is blocked if historical projects still reference it.`
            : 'This permanently removes the faculty from the directory.'
        }
      />

      {/* Delete Study Program Confirmation */}
      <ConfirmationModal
        isOpen={Boolean(deleteProdiTarget)}
        onClose={() => setDeleteProdiTarget(null)}
        onConfirm={handleConfirmDeleteProdi}
        title={`Delete "${deleteProdiTarget?.name ?? ''}"?`}
        variant="danger"
        confirmText="Delete Program"
        description={
          deleteProdiTarget && deleteProdiTarget.projectCount > 0
            ? `This study program is referenced by ${deleteProdiTarget.projectCount} project(s). Deletion will be blocked if historical projects still point to it.`
            : 'This permanently removes the study program.'
        }
      />
    </>
  );
}
