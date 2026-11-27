// src/app/admin/prodi/ProdiList.tsx
'use client';

import { useMemo, useRef, useState, useTransition } from 'react';
import { Check, GraduationCap, Loader2, Pencil, Plus, Search, Trash2, X } from 'lucide-react';
import { toast } from 'sonner';
import ConfirmationModal from '@/components/ConfirmationModal';
import { SearchableSelect } from '@/components/ui/searchable-select';
import {
  BRAND_BUTTON_CLASS,
  FIELD_INPUT_CLASS,
  FieldLabel,
  FormSectionCard,
} from '@/components/projects/FormPrimitives';
import { cn } from '@/lib/utils';
import { addProdi, deleteProdi, updateProdi } from './actions';

export type FacultyItem = { id: number; name: string };
export type ProdiItem = {
  id: number;
  name: string;
  faculty_id: number;
  faculties: { name: string } | null;
  projectCount: number;
};

type ProdiListProps = {
  prodi: ProdiItem[];
  faculties: FacultyItem[];
};

export default function ProdiList({ prodi, faculties }: ProdiListProps) {
  // Add form state
  const [newName, setNewName] = useState('');
  const [newFacultyId, setNewFacultyId] = useState('');
  const [isAdding, startAddTransition] = useTransition();
  const addFormRef = useRef<HTMLFormElement>(null);

  // Filter state
  const [query, setQuery] = useState('');
  const [filterFacultyId, setFilterFacultyId] = useState('');

  // Row edit/delete state
  const [editingId, setEditingId] = useState<number | null>(null);
  const [editName, setEditName] = useState('');
  const [editFacultyId, setEditFacultyId] = useState('');
  const [isSaving, startSaveTransition] = useTransition();
  const [deleteTarget, setDeleteTarget] = useState<ProdiItem | null>(null);

  const facultyOptions = useMemo(
    () => faculties.map(f => ({ value: String(f.id), label: f.name })),
    [faculties],
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return prodi.filter(p => {
      if (filterFacultyId && String(p.faculty_id) !== filterFacultyId) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        Boolean(p.faculties?.name.toLowerCase().includes(q))
      );
    });
  }, [prodi, query, filterFacultyId]);

  const handleAdd = (formData: FormData) => {
    if (!newFacultyId) {
      toast.error('Please select a faculty first.');
      return;
    }
    startAddTransition(async () => {
      const res = await addProdi(formData);
      if (res?.error) {
        toast.error(res.error);
        return;
      }
      toast.success('Study program added');
      setNewName('');
      addFormRef.current?.reset();
    });
  };

  const startEdit = (item: ProdiItem) => {
    setEditingId(item.id);
    setEditName(item.name);
    setEditFacultyId(String(item.faculty_id));
  };

  const handleSaveEdit = () => {
    if (!editingId) return;
    const fd = new FormData();
    fd.append('id', String(editingId));
    fd.append('name', editName);
    fd.append('faculty_id', editFacultyId);
    startSaveTransition(async () => {
      const res = await updateProdi(fd);
      if (res?.error) {
        toast.error(res.error);
        return;
      }
      toast.success('Study program updated');
      setEditingId(null);
    });
  };

  const handleConfirmDelete = () => {
    if (!deleteTarget) return;
    const target = deleteTarget;
    setDeleteTarget(null);
    const fd = new FormData();
    fd.append('id', String(target.id));
    startSaveTransition(async () => {
      const res = await deleteProdi(fd);
      if (res?.error) {
        toast.error(res.error);
        return;
      }
      toast.success(`Removed "${target.name}"`);
    });
  };

  return (
    <>
      <div className="space-y-6">
        {/* Add Program Card */}
        <FormSectionCard
          icon={<Plus className="h-4.5 w-4.5" />}
          title="Add Study Program"
          description="Attach a new study program (Prodi) to an academic faculty."
          accent="brand"
          compact
        >
          <form
            ref={addFormRef}
            action={handleAdd}
            className="grid grid-cols-1 items-end gap-4 md:grid-cols-12"
          >
            <div className="md:col-span-5">
              <FieldLabel htmlFor="prodi-new-name" required>
                Program Name
              </FieldLabel>
              <input
                type="text"
                name="name"
                id="prodi-new-name"
                value={newName}
                onChange={e => setNewName(e.target.value)}
                placeholder="e.g. Sistem Informasi"
                required
                disabled={isAdding}
                className={cn(FIELD_INPUT_CLASS, 'mt-1.5')}
              />
            </div>

            <div className="md:col-span-4">
              <FieldLabel htmlFor="prodi-new-faculty" required>
                Faculty
              </FieldLabel>
              <SearchableSelect
                id="prodi-new-faculty"
                name="faculty_id"
                required
                value={newFacultyId}
                onChange={setNewFacultyId}
                options={facultyOptions}
                placeholder="Select faculty…"
                searchPlaceholder="Search faculties…"
                className="mt-1.5"
              />
            </div>

            <div className="md:col-span-3">
              <button
                type="submit"
                disabled={isAdding}
                className={cn(BRAND_BUTTON_CLASS, 'h-11 w-full text-sm')}
              >
                {isAdding ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Plus className="h-4 w-4" />
                )}
                {isAdding ? 'Saving…' : 'Add Program'}
              </button>
            </div>
          </form>
        </FormSectionCard>

        {/* Existing Programs Card */}
        <FormSectionCard
          icon={<GraduationCap className="h-4.5 w-4.5" />}
          title="Existing Study Programs"
          description="Search by program name or filter by academic faculty."
          accent="indigo"
          badge={`${filtered.length} of ${prodi.length}`}
          compact
        >
          <div className="mb-4 grid grid-cols-1 gap-3 sm:grid-cols-12">
            <div className="relative sm:col-span-7">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={query}
                onChange={e => setQuery(e.target.value)}
                placeholder="Search study programs…"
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
            <div className="sm:col-span-5">
              <SearchableSelect
                size="sm"
                clearable
                value={filterFacultyId}
                onChange={setFilterFacultyId}
                options={facultyOptions}
                placeholder="All faculties"
                searchPlaceholder="Filter by faculty…"
                triggerClassName="h-10"
              />
            </div>
          </div>

          {filtered.length === 0 ? (
            <div className="rounded-xl border-2 border-dashed border-slate-200 bg-slate-50/70 px-4 py-8 text-center text-sm text-slate-500">
              No study programs match your filter.
            </div>
          ) : (
            <ul className="divide-y divide-slate-200/80 overflow-hidden rounded-xl border border-slate-200/90 bg-white">
              {filtered.map(program => (
                <li
                  key={program.id}
                  className="px-4 py-3 transition-colors hover:bg-slate-50/80"
                >
                  {editingId === program.id ? (
                    <div className="grid grid-cols-1 items-center gap-2.5 sm:grid-cols-12">
                      <input
                        type="text"
                        value={editName}
                        onChange={e => setEditName(e.target.value)}
                        onKeyDown={e => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            handleSaveEdit();
                          } else if (e.key === 'Escape') {
                            setEditingId(null);
                          }
                        }}
                        className={cn(FIELD_INPUT_CLASS, 'h-9 bg-white py-1.5 text-sm sm:col-span-5')}
                        autoFocus
                      />
                      <div className="sm:col-span-5">
                        <SearchableSelect
                          size="sm"
                          value={editFacultyId}
                          onChange={setEditFacultyId}
                          options={facultyOptions}
                          searchPlaceholder="Search faculties…"
                          triggerClassName="bg-white"
                        />
                      </div>
                      <div className="flex items-center justify-end gap-1.5 sm:col-span-2">
                        <button
                          type="button"
                          disabled={isSaving}
                          onClick={handleSaveEdit}
                          aria-label="Save changes"
                          className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg bg-emerald-600 text-white hover:bg-emerald-700 disabled:opacity-50"
                        >
                          {isSaving ? (
                            <Loader2 className="h-4 w-4 animate-spin" />
                          ) : (
                            <Check className="h-4 w-4" />
                          )}
                        </button>
                        <button
                          type="button"
                          disabled={isSaving}
                          onClick={() => setEditingId(null)}
                          aria-label="Cancel"
                          className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-slate-300 bg-white text-slate-500 hover:bg-slate-100"
                        >
                          <X className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="flex items-center justify-between gap-3">
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="truncate text-sm font-semibold text-slate-900">
                            {program.name}
                          </p>
                          <span className="rounded-full border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] font-medium text-slate-600">
                            {program.projectCount}{' '}
                            {program.projectCount === 1 ? 'project' : 'projects'}
                          </span>
                        </div>
                        <p className="mt-1">
                          <span className="inline-flex rounded-full bg-purple-50 px-2 py-0.5 text-xs font-medium text-purple-700 ring-1 ring-purple-200/80">
                            {program.faculties?.name ?? 'Unassigned faculty'}
                          </span>
                        </p>
                      </div>
                      <div className="flex shrink-0 items-center gap-1">
                        <button
                          type="button"
                          onClick={() => startEdit(program)}
                          aria-label={`Edit ${program.name}`}
                          className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-[var(--brand-soft)] hover:text-[color:var(--brand-ink)]"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={isSaving}
                          onClick={() => setDeleteTarget(program)}
                          aria-label={`Delete ${program.name}`}
                          className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-red-50 hover:text-red-600"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  )}
                </li>
              ))}
            </ul>
          )}
        </FormSectionCard>
      </div>

      <ConfirmationModal
        isOpen={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleConfirmDelete}
        title={`Delete "${deleteTarget?.name ?? ''}"?`}
        variant="danger"
        confirmText="Delete Program"
        description={
          deleteTarget && deleteTarget.projectCount > 0
            ? `This study program is currently used by ${deleteTarget.projectCount} project(s). Deletion will be blocked if historical projects still reference it.`
            : 'This permanently removes the study program.'
        }
      />
    </>
  );
}
