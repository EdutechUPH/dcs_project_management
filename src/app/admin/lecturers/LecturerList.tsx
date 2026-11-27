// src/app/admin/lecturers/LecturerList.tsx
'use client';

import { useMemo, useState, useTransition } from 'react';
import {
  Archive,
  BookOpen,
  Building2,
  Check,
  GitMerge,
  Loader2,
  Mail,
  Pencil,
  RotateCcw,
  School,
  Search,
  Trash2,
  UserPen,
  X,
} from 'lucide-react';
import { toast } from 'sonner';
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
import { cleanText } from '@/lib/normalize';
import { cn } from '@/lib/utils';
import { mergeLecturers, setLecturerActiveStatus } from './actions';

export type AdminLecturerRow = {
  id: number;
  name: string;
  email: string | null;
  is_active?: boolean | null;
  lecturer_faculty_join: {
    faculties: {
      id?: number;
      name: string;
    } | null;
  }[];
  lecturer_unit_join?: {
    university_units: {
      id?: number;
      name: string;
    } | null;
  }[];
  projects?: {
    course_name: string;
  }[];
};

type FilterTab = 'active' | 'duplicates' | 'no_email' | 'archived';

type LecturerListProps = {
  allLecturers: AdminLecturerRow[];
  duplicateIds: number[];
  faculties: { id: number; name: string }[];
  units: { id: number; name: string }[];
  unitsAvailable: boolean;
  isAdmin: boolean;
  deleteLecturer: (formData: FormData) => Promise<void>;
  updateLecturer: (formData: FormData) => Promise<{ error: string | null; success?: boolean }>;
};

function getInitials(name: string) {
  return cleanText(name)
    .split(/\s+/)
    .slice(0, 2)
    .map(w => w[0])
    .join('')
    .toUpperCase();
}

export default function LecturerList({
  allLecturers,
  duplicateIds,
  faculties,
  units,
  unitsAvailable,
  isAdmin,
  deleteLecturer,
  updateLecturer,
}: LecturerListProps) {
  const [activeTab, setActiveTab] = useState<FilterTab>('active');
  const [query, setQuery] = useState('');
  const [affiliationFilter, setAffiliationFilter] = useState('');

  // Unified Edit Modal state (Name + Email + Academic Faculties + University Units)
  const [editTarget, setEditTarget] = useState<AdminLecturerRow | null>(null);
  const [editName, setEditName] = useState('');
  const [editEmail, setEditEmail] = useState('');
  const [editFacultyIds, setEditFacultyIds] = useState<number[]>([]);
  const [editUnitIds, setEditUnitIds] = useState<number[]>([]);
  const [editAffiliationTab, setEditAffiliationTab] = useState<'faculties' | 'units'>('faculties');

  // Other modal states
  const [mergeSource, setMergeSource] = useState<AdminLecturerRow | null>(null);
  const [mergeTargetId, setMergeTargetId] = useState<string>('');
  const [archiveTarget, setArchiveTarget] = useState<{
    row: AdminLecturerRow;
    nextActive: boolean;
  } | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<AdminLecturerRow | null>(null);

  const [isMutating, startTransition] = useTransition();

  const duplicateSet = useMemo(() => new Set(duplicateIds), [duplicateIds]);

  const counts = useMemo(() => {
    let active = 0;
    let archived = 0;
    let noEmail = 0;
    let dup = 0;
    for (const l of allLecturers) {
      if (l.is_active === false) {
        archived++;
      } else {
        active++;
        if (!l.email?.trim()) noEmail++;
        if (duplicateSet.has(l.id)) dup++;
      }
    }
    return { active, archived, noEmail, dup };
  }, [allLecturers, duplicateSet]);

  const affiliationGroups = useMemo(
    () => [
      ...(faculties.length > 0
        ? [
            {
              label: 'Academic Faculties',
              labelClassName: 'bg-purple-50/70 text-purple-800',
              options: faculties.map(f => ({
                value: `fac:${f.name}`,
                label: f.name,
              })),
            },
          ]
        : []),
      ...(units.length > 0
        ? [
            {
              label: 'University Units',
              labelClassName: 'bg-sky-50/70 text-sky-800',
              options: units.map(u => ({
                value: `unit:${u.name}`,
                label: u.name,
              })),
            },
          ]
        : []),
    ],
    [faculties, units],
  );

  const filteredLecturers = useMemo(() => {
    const q = query.trim().toLowerCase();
    return allLecturers.filter(l => {
      const isArchived = l.is_active === false;
      if (activeTab === 'archived' && !isArchived) return false;
      if (activeTab !== 'archived' && isArchived) return false;
      if (activeTab === 'duplicates' && !duplicateSet.has(l.id)) return false;
      if (activeTab === 'no_email' && Boolean(l.email?.trim())) return false;

      if (affiliationFilter) {
        if (affiliationFilter.startsWith('fac:')) {
          const target = affiliationFilter.slice(4);
          if (!l.lecturer_faculty_join.some(j => j.faculties?.name === target)) return false;
        } else if (affiliationFilter.startsWith('unit:')) {
          const target = affiliationFilter.slice(5);
          if (!(l.lecturer_unit_join ?? []).some(j => j.university_units?.name === target)) {
            return false;
          }
        }
      }

      if (!q) return true;
      if (cleanText(l.name).toLowerCase().includes(q)) return true;
      if (l.email?.toLowerCase().includes(q)) return true;
      if (l.lecturer_faculty_join.some(j => j.faculties?.name.toLowerCase().includes(q))) {
        return true;
      }
      if (
        (l.lecturer_unit_join ?? []).some(j =>
          j.university_units?.name.toLowerCase().includes(q),
        )
      ) {
        return true;
      }
      return false;
    });
  }, [allLecturers, activeTab, duplicateSet, affiliationFilter, query]);

  const openEditModal = (lecturer: AdminLecturerRow) => {
    const facIds = lecturer.lecturer_faculty_join
      .map(j => j.faculties?.id)
      .filter((id): id is number => typeof id === 'number');
    const unitIds = (lecturer.lecturer_unit_join ?? [])
      .map(j => j.university_units?.id)
      .filter((id): id is number => typeof id === 'number');

    setEditTarget(lecturer);
    setEditName(cleanText(lecturer.name));
    setEditEmail(lecturer.email ?? '');
    setEditFacultyIds(facIds);
    setEditUnitIds(unitIds);
    setEditAffiliationTab(facIds.length === 0 && unitIds.length > 0 ? 'units' : 'faculties');
  };

  const toggleEditFaculty = (id: number) => {
    setEditFacultyIds(prev => (prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]));
  };

  const toggleEditUnit = (id: number) => {
    setEditUnitIds(prev => (prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]));
  };

  const handleSaveEdit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!editTarget) return;

    const fd = new FormData();
    fd.append('id', String(editTarget.id));
    fd.append('name', editName);
    fd.append('email', editEmail);
    fd.append('affiliations_present', '1');
    for (const fid of editFacultyIds) fd.append('faculty_ids', String(fid));
    if (unitsAvailable) {
      fd.append('units_section_present', '1');
      for (const uid of editUnitIds) fd.append('unit_ids', String(uid));
    }

    startTransition(async () => {
      const res = await updateLecturer(fd);
      if (res?.error) {
        toast.error(res.error);
        return;
      }
      toast.success(`Updated ${cleanText(editName)}`);
      setEditTarget(null);
    });
  };

  const handleConfirmArchive = () => {
    if (!archiveTarget) return;
    const { row, nextActive } = archiveTarget;
    setArchiveTarget(null);
    startTransition(async () => {
      const res = await setLecturerActiveStatus(row.id, nextActive);
      if (res.error) {
        toast.error(res.error);
        return;
      }
      toast.success(nextActive ? `Restored ${row.name}` : `Archived ${row.name}`);
    });
  };

  const handleConfirmDelete = () => {
    if (!deleteTarget) return;
    const target = deleteTarget;
    setDeleteTarget(null);
    const fd = new FormData();
    fd.append('id', String(target.id));
    startTransition(async () => {
      await deleteLecturer(fd);
      toast.success(`Deleted ${target.name}`);
    });
  };

  const handleConfirmMerge = () => {
    if (!mergeSource || !mergeTargetId) return;
    const targetId = parseInt(mergeTargetId, 10);
    if (!Number.isFinite(targetId)) return;

    startTransition(async () => {
      const res = await mergeLecturers(mergeSource.id, targetId);
      if (res.error) {
        toast.error(res.error);
        return;
      }
      const targetName =
        allLecturers.find(l => l.id === targetId)?.name ?? 'target contact';
      toast.success(
        `Merged "${mergeSource.name}" into "${targetName}" (${res.movedProjects ?? 0} project${
          res.movedProjects === 1 ? '' : 's'
        } moved).`,
      );
      setMergeSource(null);
      setMergeTargetId('');
    });
  };

  const mergeTargetOptions = useMemo(() => {
    if (!mergeSource) return [];
    return allLecturers
      .filter(l => l.id !== mergeSource.id)
      .map(target => ({
        value: String(target.id),
        label: cleanText(target.name),
        sublabel: target.email || 'No email on file',
        badge: `${target.projects?.length ?? 0} proj`,
        keywords: [
          ...target.lecturer_faculty_join.map(j => j.faculties?.name ?? ''),
          ...(target.lecturer_unit_join ?? []).map(j => j.university_units?.name ?? ''),
        ].join(' '),
      }));
  }, [allLecturers, mergeSource]);

  const tabs: { id: FilterTab; label: string; count: number; tone?: 'amber' | 'slate' }[] = [
    { id: 'active', label: 'Active', count: counts.active },
    ...(counts.dup > 0
      ? [{ id: 'duplicates' as const, label: 'Duplicates', count: counts.dup, tone: 'amber' as const }]
      : []),
    { id: 'no_email', label: 'No Email', count: counts.noEmail },
    ...(counts.archived > 0
      ? [{ id: 'archived' as const, label: 'Archived', count: counts.archived, tone: 'slate' as const }]
      : []),
  ];

  return (
    <>
      <FormSectionCard
        icon={<BookOpen className="h-4.5 w-4.5" />}
        title="Directory"
        description="Search by name, email, faculty, or university unit. Click Edit on any person to manage their details, faculties, and units together."
        accent="emerald"
        badge={`${filteredLecturers.length} shown`}
        compact
      >
        {/* Filter tabs + Search controls */}
        <div className="mb-4 space-y-3">
          <div className="flex flex-wrap items-center gap-1.5">
            {tabs.map(tab => {
              const selected = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={cn(
                    'inline-flex cursor-pointer items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-all',
                    selected
                      ? 'border-[var(--brand)] bg-[var(--brand-soft)] text-[color:var(--brand-ink)] shadow-2xs'
                      : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:text-slate-900',
                  )}
                >
                  <span>{tab.label}</span>
                  <span
                    className={cn(
                      'rounded-full px-1.5 py-0.5 text-[10px] font-bold tabular-nums leading-none',
                      tab.tone === 'amber'
                        ? 'bg-amber-100 text-amber-800'
                        : selected
                          ? 'bg-white text-[color:var(--brand-ink)]'
                          : 'bg-slate-100 text-slate-600',
                    )}
                  >
                    {tab.count}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-12">
            <div className="relative sm:col-span-7">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={query}
                onChange={e => setQuery(e.target.value)}
                placeholder="Search name, email, faculty, or unit…"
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
                value={affiliationFilter}
                onChange={setAffiliationFilter}
                groups={affiliationGroups}
                placeholder="All faculties & units"
                searchPlaceholder="Filter by faculty or unit…"
                triggerClassName="h-10"
              />
            </div>
          </div>
        </div>

        {/* Rows */}
        {filteredLecturers.length === 0 ? (
          <div className="rounded-xl border-2 border-dashed border-slate-200 bg-slate-50/70 px-4 py-10 text-center text-sm text-slate-500">
            No contacts match your current search or filter.
          </div>
        ) : (
          <ul className="divide-y divide-slate-200/80 overflow-hidden rounded-xl border border-slate-200/90 bg-white">
            {filteredLecturers.map(lecturer => {
              const projectCount = lecturer.projects?.length ?? 0;
              const isDup = duplicateSet.has(lecturer.id);
              const isArchived = lecturer.is_active === false;

              return (
                <li
                  key={lecturer.id}
                  className={cn(
                    'px-4 py-3.5 transition-colors hover:bg-slate-50/80',
                    isDup && !isArchived && 'bg-amber-50/30',
                  )}
                >
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <div className="flex min-w-0 flex-1 items-start gap-3">
                      <span
                        className={cn(
                          'mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full border text-xs font-bold',
                          isArchived
                            ? 'border-slate-200 bg-slate-100 text-slate-500'
                            : 'border-[var(--brand-border)] bg-[var(--brand-soft)] text-[color:var(--brand-ink)]',
                        )}
                      >
                        {getInitials(lecturer.name)}
                      </span>

                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="truncate text-sm font-semibold text-slate-900">
                            {cleanText(lecturer.name)}
                          </p>
                          <span className="rounded-full border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] font-medium text-slate-600">
                            {projectCount} {projectCount === 1 ? 'project' : 'projects'}
                          </span>
                          {isDup && !isArchived && (
                            <span className="rounded-full border border-amber-300 bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-800">
                              Possible duplicate
                            </span>
                          )}
                          {isArchived && (
                            <span className="rounded-full border border-slate-200 bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-600">
                              Archived
                            </span>
                          )}
                        </div>

                        <p className="mt-0.5 flex items-center gap-1.5 text-xs text-slate-500">
                          <Mail className="h-3 w-3 shrink-0 text-slate-400" />
                          {lecturer.email ? (
                            <span className="truncate">{lecturer.email}</span>
                          ) : (
                            <span className="italic text-slate-400">No email on file</span>
                          )}
                        </p>

                        {(lecturer.lecturer_faculty_join.length > 0 ||
                          (lecturer.lecturer_unit_join ?? []).length > 0) && (
                          <div className="mt-2 flex flex-wrap gap-1.5">
                            {lecturer.lecturer_faculty_join.map(
                              (join, index) =>
                                join.faculties && (
                                  <span
                                    key={`fac-${index}`}
                                    className="rounded-full bg-purple-50 px-2 py-0.5 text-[11px] font-medium text-purple-700 ring-1 ring-purple-200/80"
                                  >
                                    {join.faculties.name}
                                  </span>
                                ),
                            )}
                            {(lecturer.lecturer_unit_join ?? []).map(
                              (join, index) =>
                                join.university_units && (
                                  <span
                                    key={`unit-${index}`}
                                    className="rounded-full bg-sky-50 px-2 py-0.5 text-[11px] font-medium text-sky-800 ring-1 ring-sky-200/80"
                                  >
                                    {join.university_units.name}
                                  </span>
                                ),
                            )}
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="flex shrink-0 flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => openEditModal(lecturer)}
                        className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-700 transition-colors hover:border-[var(--brand-border)] hover:bg-[var(--brand-soft)] hover:text-[color:var(--brand-ink)]"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                        Edit
                      </button>
                      <button
                        type="button"
                        disabled={isMutating}
                        onClick={() =>
                          setArchiveTarget({ row: lecturer, nextActive: isArchived })
                        }
                        title={
                          isArchived
                            ? 'Restore to active pickers'
                            : 'Archive (hide from future pickers)'
                        }
                        className="inline-flex h-8 cursor-pointer items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-semibold text-slate-600 transition-colors hover:border-slate-300 hover:bg-slate-100 disabled:opacity-50"
                      >
                        {isArchived ? (
                          <RotateCcw className="h-3.5 w-3.5" />
                        ) : (
                          <Archive className="h-3.5 w-3.5" />
                        )}
                        {isArchived ? 'Restore' : 'Archive'}
                      </button>
                      {isAdmin && (
                        <button
                          type="button"
                          onClick={() => {
                            setMergeSource(lecturer);
                            setMergeTargetId('');
                          }}
                          className="inline-flex h-8 cursor-pointer items-center gap-1 rounded-lg border border-amber-300 bg-amber-50/70 px-2.5 text-xs font-semibold text-amber-800 transition-colors hover:bg-amber-100"
                        >
                          <GitMerge className="h-3.5 w-3.5" />
                          Merge
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={isMutating}
                        onClick={() => setDeleteTarget(lecturer)}
                        aria-label={`Delete ${lecturer.name}`}
                        className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-400 transition-colors hover:border-red-200 hover:bg-red-50 hover:text-red-600 disabled:opacity-50"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </FormSectionCard>

      {/* Unified Large Edit Modal (Name, Email, Academic Faculties & University Units) */}
      <Dialog
        open={Boolean(editTarget)}
        onOpenChange={open => {
          if (!open) setEditTarget(null);
        }}
      >
        <DialogContent className="flex max-h-[90vh] flex-col gap-0 overflow-hidden rounded-2xl border-slate-300/90 p-0 sm:max-w-[720px]">
          <DialogHeader className="border-b border-slate-200/80 bg-slate-50/80 px-6 py-4">
            <div className="flex items-center gap-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[var(--brand-border)] bg-[var(--brand-soft)] text-[color:var(--brand)] shadow-2xs">
                <UserPen className="h-5 w-5" />
              </span>
              <div className="min-w-0">
                <DialogTitle className="truncate text-base font-semibold text-slate-900">
                  Edit Contact &amp; Affiliations
                </DialogTitle>
                <DialogDescription className="mt-0.5 text-xs text-slate-500">
                  Update details, Academic Faculties, and University Units in one place. Unticking
                  only affects future projects and never alters past records.
                </DialogDescription>
              </div>
            </div>
          </DialogHeader>

          <form onSubmit={handleSaveEdit} className="flex min-h-0 flex-1 flex-col">
            <div className="flex-1 space-y-6 overflow-y-auto px-6 py-5">
              {/* Name & Email */}
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <FieldLabel htmlFor="modal-edit-name" required>
                    Full Name
                  </FieldLabel>
                  <input
                    id="modal-edit-name"
                    type="text"
                    value={editName}
                    onChange={e => setEditName(e.target.value)}
                    placeholder="e.g. Dr. Jane Doe"
                    required
                    disabled={isMutating}
                    className={cn(FIELD_INPUT_CLASS, 'mt-1.5')}
                  />
                </div>
                <div>
                  <FieldLabel htmlFor="modal-edit-email" hint="(recommended)">
                    Email
                  </FieldLabel>
                  <input
                    id="modal-edit-email"
                    type="email"
                    value={editEmail}
                    onChange={e => setEditEmail(e.target.value)}
                    placeholder="jane@uph.edu"
                    disabled={isMutating}
                    className={cn(FIELD_INPUT_CLASS, 'mt-1.5')}
                  />
                </div>
              </div>

              {/* Current selected summary pills */}
              {(editFacultyIds.length > 0 || editUnitIds.length > 0) && (
                <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 px-3.5 py-2.5">
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                    Assigned Affiliations ({editFacultyIds.length + editUnitIds.length})
                  </p>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {editFacultyIds.map(fid => {
                      const fac = faculties.find(f => f.id === fid);
                      if (!fac) return null;
                      return (
                        <button
                          key={`chip-f-${fid}`}
                          type="button"
                          onClick={() => toggleEditFaculty(fid)}
                          title="Click to remove"
                          className="inline-flex cursor-pointer items-center gap-1 rounded-full bg-purple-100/90 px-2.5 py-0.5 text-xs font-medium text-purple-800 transition-colors hover:bg-purple-200"
                        >
                          {fac.name}
                          <X className="h-3 w-3" />
                        </button>
                      );
                    })}
                    {editUnitIds.map(uid => {
                      const unit = units.find(u => u.id === uid);
                      if (!unit) return null;
                      return (
                        <button
                          key={`chip-u-${uid}`}
                          type="button"
                          onClick={() => toggleEditUnit(uid)}
                          title="Click to remove"
                          className="inline-flex cursor-pointer items-center gap-1 rounded-full bg-sky-100/90 px-2.5 py-0.5 text-xs font-medium text-sky-800 transition-colors hover:bg-sky-200"
                        >
                          {unit.name}
                          <X className="h-3 w-3" />
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Faculties & University Units Switcher */}
              <div>
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <div className="grid w-full grid-cols-2 gap-1.5 rounded-xl border border-slate-200 bg-slate-100/80 p-1">
                    <button
                      type="button"
                      onClick={() => setEditAffiliationTab('faculties')}
                      className={cn(
                        'flex cursor-pointer items-center justify-center gap-2 rounded-lg px-3 py-2 text-xs font-semibold transition-all sm:text-sm',
                        editAffiliationTab === 'faculties'
                          ? 'bg-white text-[color:var(--brand-ink)] shadow-xs ring-1 ring-slate-200'
                          : 'text-slate-600 hover:text-slate-900',
                      )}
                    >
                      <School className="h-4 w-4 shrink-0" />
                      <span>Academic Faculties</span>
                      <span
                        className={cn(
                          'rounded-full px-1.5 py-0.5 text-[11px] font-bold tabular-nums leading-none',
                          editFacultyIds.length > 0
                            ? 'bg-purple-100 text-purple-800'
                            : 'bg-slate-200/80 text-slate-600',
                        )}
                      >
                        {editFacultyIds.length}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditAffiliationTab('units')}
                      className={cn(
                        'flex cursor-pointer items-center justify-center gap-2 rounded-lg px-3 py-2 text-xs font-semibold transition-all sm:text-sm',
                        editAffiliationTab === 'units'
                          ? 'bg-white text-[color:var(--brand-ink)] shadow-xs ring-1 ring-slate-200'
                          : 'text-slate-600 hover:text-slate-900',
                      )}
                    >
                      <Building2 className="h-4 w-4 shrink-0" />
                      <span>University Units</span>
                      <span
                        className={cn(
                          'rounded-full px-1.5 py-0.5 text-[11px] font-bold tabular-nums leading-none',
                          editUnitIds.length > 0
                            ? 'bg-sky-100 text-sky-800'
                            : 'bg-slate-200/80 text-slate-600',
                        )}
                      >
                        {editUnitIds.length}
                      </span>
                    </button>
                  </div>
                </div>

                {editAffiliationTab === 'faculties' ? (
                  <div className="flex max-h-72 flex-col gap-1.5 overflow-y-auto rounded-xl border border-slate-200/90 bg-slate-50/40 p-2.5">
                    {faculties.map(faculty => {
                      const checked = editFacultyIds.includes(faculty.id);
                      return (
                        <button
                          key={faculty.id}
                          type="button"
                          onClick={() => toggleEditFaculty(faculty.id)}
                          aria-pressed={checked}
                          className={cn(
                            'flex w-full cursor-pointer items-center gap-2.5 rounded-xl border px-3.5 py-2.5 text-left text-sm font-medium transition-all',
                            checked
                              ? 'border-[var(--brand)] bg-[var(--brand-soft)] text-[color:var(--brand-ink)] shadow-2xs ring-1 ring-[var(--brand-ring)]'
                              : 'border-slate-200/90 bg-white text-slate-700 hover:border-slate-300',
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
                          <span>{faculty.name}</span>
                        </button>
                      );
                    })}
                  </div>
                ) : unitsAvailable ? (
                  <div className="flex max-h-72 flex-col gap-1.5 overflow-y-auto rounded-xl border border-slate-200/90 bg-slate-50/40 p-2.5">
                    {units.map(unit => {
                      const checked = editUnitIds.includes(unit.id);
                      return (
                        <button
                          key={unit.id}
                          type="button"
                          onClick={() => toggleEditUnit(unit.id)}
                          aria-pressed={checked}
                          className={cn(
                            'flex w-full cursor-pointer items-center gap-2.5 rounded-xl border px-3.5 py-2.5 text-left text-sm font-medium transition-all',
                            checked
                              ? 'border-[var(--brand)] bg-[var(--brand-soft)] text-[color:var(--brand-ink)] shadow-2xs ring-1 ring-[var(--brand-ring)]'
                              : 'border-slate-200/90 bg-white text-slate-700 hover:border-slate-300',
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
                          <span>{unit.name}</span>
                        </button>
                      );
                    })}
                  </div>
                ) : (
                  <p className="rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-xs text-amber-900">
                    Run <code className="font-mono">db_schema_lecturer_units.sql</code> in the
                    Supabase SQL Editor to enable University Unit tagging.
                  </p>
                )}
              </div>
            </div>

            <DialogFooter className="gap-2 border-t border-slate-200/80 bg-slate-50/80 px-6 py-3.5">
              <button
                type="button"
                disabled={isMutating}
                onClick={() => setEditTarget(null)}
                className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isMutating || !editName.trim()}
                className={cn(BRAND_BUTTON_CLASS, 'px-5 py-2 text-sm')}
              >
                {isMutating && <Loader2 className="h-4 w-4 animate-spin" />}
                {isMutating ? 'Saving…' : 'Save Changes'}
              </button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Archive / Restore Confirmation */}
      <ConfirmationModal
        isOpen={Boolean(archiveTarget)}
        onClose={() => setArchiveTarget(null)}
        onConfirm={handleConfirmArchive}
        title={
          archiveTarget?.nextActive
            ? `Restore ${archiveTarget.row.name}?`
            : `Archive ${archiveTarget?.row.name ?? ''}?`
        }
        variant={archiveTarget?.nextActive ? 'info' : 'warning'}
        confirmText={archiveTarget?.nextActive ? 'Restore Contact' : 'Archive Contact'}
        description={
          archiveTarget?.nextActive
            ? 'They will appear in project pickers again.'
            : 'They will be hidden from future project pickers. All historical projects, videos, and lecturer feedback remain 100% intact, and you can restore them anytime.'
        }
      />

      {/* Delete Confirmation / Guard */}
      <ConfirmationModal
        isOpen={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={
          deleteTarget && (deleteTarget.projects?.length ?? 0) > 0
            ? () => setDeleteTarget(null)
            : handleConfirmDelete
        }
        title={
          deleteTarget && (deleteTarget.projects?.length ?? 0) > 0
            ? `Cannot delete ${deleteTarget.name}`
            : `Delete ${deleteTarget?.name ?? ''}?`
        }
        variant={deleteTarget && (deleteTarget.projects?.length ?? 0) > 0 ? 'warning' : 'danger'}
        confirmText={
          deleteTarget && (deleteTarget.projects?.length ?? 0) > 0 ? 'Got it' : 'Delete Permanently'
        }
        description={
          deleteTarget && (deleteTarget.projects?.length ?? 0) > 0
            ? `${deleteTarget.name} is attached to ${deleteTarget.projects?.length} project(s) (${deleteTarget.projects
                ?.slice(0, 3)
                .map(p => p.course_name)
                .join(', ')}${
                (deleteTarget.projects?.length ?? 0) > 3 ? '…' : ''
              }). Use "Archive" to hide them going forward, or "Merge" to combine duplicate records.`
            : 'This permanently deletes this record (0 projects linked).'
        }
      />

      {/* Admin Safe-Merge Dialog with SearchableSelect */}
      <Dialog
        open={Boolean(mergeSource)}
        onOpenChange={open => {
          if (!open) {
            setMergeSource(null);
            setMergeTargetId('');
          }
        }}
      >
        <DialogContent className="overflow-hidden rounded-2xl border-slate-300/90 p-0 sm:max-w-[500px]">
          <DialogHeader className="border-b border-slate-200/80 bg-slate-50/80 px-6 py-4">
            <DialogTitle className="text-base font-semibold text-slate-900">
              Merge Duplicate Contact
            </DialogTitle>
            <DialogDescription className="text-sm text-slate-500">
              Move all projects, faculty links, and unit links from{' '}
              <strong className="text-slate-900">{mergeSource?.name}</strong> into the canonical
              record below, then delete the duplicate.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 px-6 py-5">
            <div>
              <FieldLabel htmlFor="merge-target-lecturer" required>
                Keep &amp; merge into
              </FieldLabel>
              <SearchableSelect
                id="merge-target-lecturer"
                value={mergeTargetId}
                onChange={setMergeTargetId}
                options={mergeTargetOptions}
                placeholder="Search and select the canonical contact…"
                searchPlaceholder="Search name, email, or faculty…"
                className="mt-1.5"
              />
            </div>

            {mergeSource && (mergeSource.projects?.length ?? 0) > 0 && (
              <p className="rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-900">
                <strong>{mergeSource.projects?.length}</strong> project
                {mergeSource.projects?.length === 1 ? '' : 's'} currently linked to{' '}
                <strong>{mergeSource.name}</strong> will be safely reassigned before removing this
                duplicate.
              </p>
            )}
          </div>

          <DialogFooter className="gap-2 border-t border-slate-200/80 bg-slate-50/80 px-6 py-3.5">
            <button
              type="button"
              disabled={isMutating}
              onClick={() => {
                setMergeSource(null);
                setMergeTargetId('');
              }}
              className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={!mergeTargetId || isMutating}
              onClick={handleConfirmMerge}
              className={cn(BRAND_BUTTON_CLASS, 'px-4 py-2 text-sm')}
            >
              {isMutating && <Loader2 className="h-4 w-4 animate-spin" />}
              Confirm Merge
            </button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
