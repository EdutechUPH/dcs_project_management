'use client';

import { useState, useMemo, useTransition, useActionState } from 'react';
import {
  Camera,
  Check,
  ExternalLink,
  FileText,
  FolderOpen,
  Link2,
  Mic,
  Palette,
  Pencil,
  PlusCircle,
  Presentation,
  Share2,
  StickyNote,
  Trash2,
} from 'lucide-react';
import { toast } from 'sonner';
import { updateProjectDetails, deleteProject, toggleProjectStatus } from './actions';
import {
  linkLecturerToFaculties,
  linkLecturerToUnits,
} from '@/app/admin/lecturers/actions';
import AddLecturerModal from '@/app/projects/new/AddLecturerModal';
import LecturerCombobox from '@/components/projects/LecturerCombobox';
import SubmitButton from '@/components/SubmitButton';
import ConfirmationModal from '@/components/ConfirmationModal';
import { formatDate } from '@/lib/dates';
import {
  CATEGORY_CONFIGS,
  EVENT_COVERAGE_OPTIONS,
  PODCAST_FORMAT_OPTIONS,
  SOCIAL_PLATFORM_OPTIONS,
  WORK_SERVICE_VALUES,
  getCategoryConfig,
  normalizeCategory,
  normalizeWorkScope,
  type ProjectCategory,
  type WorkService,
} from '@/lib/project-categories';
import { cn } from '@/lib/utils';
import { type Project as ProjectType, type LecturerDirectoryItem } from '@/lib/types';
import {
  BRAND_BUTTON_CLASS,
  BRAND_GHOST_BUTTON_CLASS,
  FIELD_INPUT_CLASS,
  FieldLabel,
  FormSectionCard,
  TYPE,
} from '@/components/projects/FormPrimitives';
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { SearchableSelect } from '@/components/ui/searchable-select';

type TermOption = {
  id: number;
  name: string;
  yearName?: string | null;
  isActiveYear?: boolean;
};

type MasterLists = {
  terms: TermOption[];
  faculties: { id: number; name: string }[];
  prodi: { id: number; name: string; faculty_id: number }[];
  designTypes: string[];
  universityUnits: string[];
  universityUnitOptions: { id: number; name: string }[];
  lecturers: LecturerDirectoryItem[];
};

type EditProjectDetailsProps = {
  project: ProjectType;
  masterLists: MasterLists;
  userRole: string;
};

type ProjectStatusValue = 'Active' | 'Done' | 'Pending' | 'Cancelled';

function CompactDetail({ label, value }: { label: string; value: string | null | undefined }) {
  return (
    <div className="min-w-0">
      <dt className={TYPE.metaLabel}>{label}</dt>
      <dd className="mt-1 truncate text-sm font-medium text-slate-900" title={value || undefined}>
        {value || <span className="font-normal text-slate-400">—</span>}
      </dd>
    </div>
  );
}

export default function EditProjectDetails({
  project,
  masterLists,
  userRole,
}: EditProjectDetailsProps) {
  const initialCategory = normalizeCategory(project.project_category);
  const initialScope = normalizeWorkScope(project.work_scope, project.project_type);
  const initialDesignTypes = Array.isArray(project.design_types) ? project.design_types : [];

  const [isEditing, setIsEditing] = useState(false);
  const [category, setCategory] = useState<ProjectCategory>(initialCategory);
  const [selectedTermId, setSelectedTermId] = useState(
    project.term_id ? String(project.term_id) : '',
  );
  const [workScope, setWorkScope] = useState<string[]>(initialScope);
  const [selectedDesignTypes, setSelectedDesignTypes] = useState<string[]>(initialDesignTypes);
  const [selectedCoverageTypes, setSelectedCoverageTypes] = useState<string[]>(
    project.category_specs?.coverage_types ?? [],
  );
  const [selectedPlatforms, setSelectedPlatforms] = useState<string[]>(
    project.category_specs?.platforms ?? [],
  );
  const [requesterValue, setRequesterValue] = useState(project.requester_name || '');
  const [useCustomUnit, setUseCustomUnit] = useState(
    Boolean(project.requester_name && !masterLists.universityUnits.includes(project.requester_name)),
  );
  const [selectedFaculty, setSelectedFaculty] = useState(
    project.faculty_id ? String(project.faculty_id) : '',
  );
  const [selectedProdi, setSelectedProdi] = useState(
    project.prodi_id ? String(project.prodi_id) : '',
  );
  const [lecturerDirectory, setLecturerDirectory] = useState<LecturerDirectoryItem[]>(
    masterLists.lecturers,
  );
  const [selectedLecturerId, setSelectedLecturerId] = useState(
    project.lecturer_id ? String(project.lecturer_id) : '',
  );
  const [isLecturerModalOpen, setIsLecturerModalOpen] = useState(false);
  const [modalInitialName, setModalInitialName] = useState('');
  const [isDirty, setIsDirty] = useState(false);
  const [isPendingStatus, startStatusTransition] = useTransition();
  const [showConfirm, setShowConfirm] = useState(false);

  const categoryCfg = getCategoryConfig(category);

  // Programs belonging to the selected faculty, plus a historical safeguard:
  // if this project's saved prodi later moved to another faculty, keep it selectable
  // while viewing the project's original faculty so old projects stay cleanly editable.
  const prodiOptions = useMemo(() => {
    if (!selectedFaculty) return [];
    const facNum = parseInt(selectedFaculty, 10);
    const inFaculty = masterLists.prodi
      .filter(p => p.faculty_id === facNum)
      .map(p => ({ value: String(p.id), label: p.name, badge: undefined as string | undefined }));

    if (
      project.prodi_id &&
      String(project.faculty_id ?? '') === selectedFaculty &&
      !inFaculty.some(opt => opt.value === String(project.prodi_id))
    ) {
      const movedProdi = masterLists.prodi.find(p => p.id === project.prodi_id);
      const label = movedProdi?.name ?? project.prodi?.name;
      if (label) {
        inFaculty.unshift({
          value: String(project.prodi_id),
          label,
          badge: 'Moved faculty',
        });
      }
    }
    return inFaculty;
  }, [selectedFaculty, masterLists.prodi, project.faculty_id, project.prodi_id, project.prodi?.name]);

  const upsertDirectoryLecturer = (item: LecturerDirectoryItem) => {
    setLecturerDirectory(prev => {
      const exists = prev.some(l => l.id === item.id);
      return exists ? prev.map(l => (l.id === item.id ? item : l)) : [...prev, item];
    });
  };

  const termGroups = useMemo(() => {
    const groups = new Map<string, { label: string; items: TermOption[] }>();
    for (const term of masterLists.terms) {
      const label = term.yearName
        ? term.isActiveYear
          ? `${term.yearName} (Active)`
          : term.yearName
        : 'Terms';
      const existing = groups.get(label) ?? { label, items: [] };
      existing.items.push(term);
      groups.set(label, existing);
    }
    return [...groups.values()];
  }, [masterLists.terms]);

  const selectedUnitObj = !selectedFaculty
    ? masterLists.universityUnitOptions.find(u => u.name === requesterValue) ??
      (requesterValue.trim().toUpperCase() === 'CTL'
        ? masterLists.universityUnitOptions.find(u => u.name.toLowerCase().includes('ctl')) ?? null
        : null)
    : null;

  const handleLinkAndSelectLecturer = async (lecturer: LecturerDirectoryItem) => {
    const facultyIdNum = selectedFaculty ? parseInt(selectedFaculty, 10) : null;
    if (facultyIdNum && !lecturer.faculty_ids.includes(facultyIdNum)) {
      const res = await linkLecturerToFaculties(lecturer.id, [facultyIdNum]);
      if (res.error || !res.data) {
        toast.error(res.error || 'Could not link lecturer to this faculty.');
        return;
      }
      upsertDirectoryLecturer(res.data);
      toast.success(`Linked ${res.data.name} to faculty`);
      setSelectedLecturerId(String(res.data.id));
    } else if (!facultyIdNum && selectedUnitObj && !(lecturer.unit_ids ?? []).includes(selectedUnitObj.id)) {
      const res = await linkLecturerToUnits(lecturer.id, [selectedUnitObj.id]);
      if (res.error || !res.data) {
        toast.error(res.error || 'Could not link contact to this unit.');
        return;
      }
      upsertDirectoryLecturer(res.data);
      toast.success(`Linked ${res.data.name} to ${selectedUnitObj.name}`);
      setSelectedLecturerId(String(res.data.id));
    } else {
      setSelectedLecturerId(String(lecturer.id));
    }
    setIsDirty(true);
  };

  const updateDetailsWithId = updateProjectDetails.bind(null, project.id);
  const [deleteState, deleteAction] = useActionState(deleteProject, { error: null });

  const handleStatusChange = (newStatus: ProjectStatusValue) => {
    if (newStatus === project.status) return;
    startStatusTransition(async () => {
      const result = await toggleProjectStatus(project.id, newStatus);
      if (result.error) {
        toast.error(result.error);
      } else if (result.message) {
        toast.success(result.message);
      }
    });
  };

  const handleValuesChange = () => setIsDirty(true);

  const toggleService = (service: WorkService) => {
    setWorkScope(prev => {
      if (prev.includes(service)) {
        if (prev.length === 1) return prev;
        return prev.filter(s => s !== service);
      }
      return [...prev, service];
    });
    setIsDirty(true);
  };

  const toggleDesignType = (name: string) => {
    setSelectedDesignTypes(prev =>
      prev.includes(name) ? prev.filter(t => t !== name) : [...prev, name],
    );
    setIsDirty(true);
  };

  const toggleCoverageType = (name: string) => {
    setSelectedCoverageTypes(prev =>
      prev.includes(name) ? prev.filter(t => t !== name) : [...prev, name],
    );
    setIsDirty(true);
  };

  const togglePlatform = (name: string) => {
    setSelectedPlatforms(prev =>
      prev.includes(name) ? prev.filter(t => t !== name) : [...prev, name],
    );
    setIsDirty(true);
  };

  const isCategoryBriefActive =
    category === 'Workshop' ||
    category === 'Event Documentation' ||
    category === 'Podcast' ||
    category === 'Social Media';

  const isGraphicDesignActive =
    category === 'Graphic Design' || workScope.includes('Graphic Design');

  // Include any legacy saved design types that were later deleted from Admin so they remain toggleable
  const allDesignTypeOptions = Array.from(
    new Set([...masterLists.designTypes, ...selectedDesignTypes]),
  );

  const handleCancel = () => {
    if (isDirty) setShowConfirm(true);
    else setIsEditing(false);
  };

  const resetForm = () => {
    setIsEditing(false);
    setIsDirty(false);
    setCategory(initialCategory);
    setSelectedTermId(project.term_id ? String(project.term_id) : '');
    setWorkScope(initialScope);
    setSelectedDesignTypes(initialDesignTypes);
    setRequesterValue(project.requester_name || '');
    setUseCustomUnit(
      Boolean(
        project.requester_name && !masterLists.universityUnits.includes(project.requester_name),
      ),
    );
    setSelectedFaculty(project.faculty_id ? String(project.faculty_id) : '');
    setSelectedProdi(project.prodi_id ? String(project.prodi_id) : '');
    setSelectedLecturerId(project.lecturer_id ? String(project.lecturer_id) : '');
  };

  const statusSelectStyle =
    project.status === 'Done'
      ? 'border-emerald-300 bg-emerald-50 text-emerald-800'
      : project.status === 'Pending'
        ? 'border-amber-300 bg-amber-50 text-amber-800'
        : project.status === 'Cancelled'
          ? 'border-red-300 bg-red-50 text-red-800'
          : 'border-slate-300 bg-white text-slate-800';

  const statusOptions: { value: ProjectStatusValue; label: string; dotClass: string }[] = [
    { value: 'Active', label: 'Active', dotClass: 'bg-blue-500' },
    { value: 'Pending', label: 'Pending', dotClass: 'bg-amber-500' },
    { value: 'Done', label: 'Done', dotClass: 'bg-emerald-500' },
    { value: 'Cancelled', label: 'Cancelled', dotClass: 'bg-red-500' },
  ];

  const statusControl = (
    <div className="flex items-center gap-2">
      <label htmlFor="project-status-select" className="text-xs font-medium text-slate-500">
        Status
      </label>
      <Select
        value={(project.status || 'Active') as ProjectStatusValue}
        onValueChange={val => handleStatusChange(val as ProjectStatusValue)}
        disabled={isPendingStatus}
      >
        <SelectTrigger
          id="project-status-select"
          className={cn('h-9 w-auto min-w-[122px] gap-2 px-3 text-sm font-semibold', statusSelectStyle)}
        >
          <SelectValue />
        </SelectTrigger>
        <SelectContent align="end">
          {statusOptions.map(opt => (
            <SelectItem key={opt.value} value={opt.value}>
              <span className="inline-flex items-center gap-2">
                <span className={cn('h-2 w-2 rounded-full', opt.dotClass)} aria-hidden />
                {opt.label}
              </span>
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );

  if (isEditing) {
    return (
      <>
        <FormSectionCard
          icon={<Pencil className="h-4.5 w-4.5" />}
          title="Edit Project Details"
          description="Update category, services, schedule, academic unit, folder link, or notes."
          accent="brand"
          badge={isDirty ? 'Unsaved changes' : undefined}
          action={statusControl}
        >
          <form
            action={async formData => {
              const result = await updateDetailsWithId(formData);
              if (result && 'error' in result && result.error) {
                toast.error(result.error);
                return;
              }
              setIsEditing(false);
              setIsDirty(false);
              toast.success('Project details saved');
            }}
          >
            {workScope.map(service => (
              <input key={service} type="hidden" name="work_scope" value={service} />
            ))}

            <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
              <div className="md:col-span-2">
                <FieldLabel htmlFor="course_name" required>
                  {categoryCfg.titleLabel}
                </FieldLabel>
                <input
                  type="text"
                  name="course_name"
                  id="course_name"
                  defaultValue={project.course_name}
                  onChange={handleValuesChange}
                  required
                  className={cn(FIELD_INPUT_CLASS, 'mt-1.5 font-medium')}
                />
              </div>

              <div>
                <FieldLabel htmlFor="project_category" required>
                  Category
                </FieldLabel>
                <input type="hidden" name="project_category" value={category} />
                <div className="mt-1.5">
                  <Select
                    value={category}
                    onValueChange={val => {
                      setCategory(normalizeCategory(val));
                      handleValuesChange();
                    }}
                  >
                    <SelectTrigger id="project_category" className="h-11 text-[15px] font-medium">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {CATEGORY_CONFIGS.map(c => (
                        <SelectItem key={c.value} value={c.value}>
                          <span className="inline-flex items-center gap-2">
                            <span className={cn('h-2 w-2 rounded-full', c.dotClass)} aria-hidden />
                            {c.label}
                          </span>
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <div>
                <FieldLabel htmlFor="term_id" required>
                  Term
                </FieldLabel>
                <input type="hidden" name="term_id" value={selectedTermId} />
                <div className="mt-1.5">
                  <Select
                    value={selectedTermId || undefined}
                    onValueChange={val => {
                      setSelectedTermId(val);
                      handleValuesChange();
                    }}
                  >
                    <SelectTrigger id="term_id" className="h-11 text-[15px] font-medium">
                      <SelectValue placeholder="Select term…" />
                    </SelectTrigger>
                    <SelectContent>
                      {termGroups.length > 1
                        ? termGroups.map((group, idx) => (
                            <SelectGroup key={group.label}>
                              <SelectLabel
                                className={cn(
                                  idx > 0 && 'mt-1.5',
                                  group.label.includes('(Active)')
                                    ? 'bg-[var(--brand-soft)] text-[color:var(--brand-ink)]'
                                    : 'bg-slate-50 text-slate-600',
                                )}
                              >
                                {group.label}
                              </SelectLabel>
                              {group.items.map(item => (
                                <SelectItem key={item.id} value={String(item.id)}>
                                  {item.name}
                                </SelectItem>
                              ))}
                            </SelectGroup>
                          ))
                        : masterLists.terms.map(item => (
                            <SelectItem key={item.id} value={String(item.id)}>
                              {item.name}
                            </SelectItem>
                          ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <div className="md:col-span-2">
                <FieldLabel hint="(select all that apply)">Services</FieldLabel>
                <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2 md:grid-cols-3">
                  {WORK_SERVICE_VALUES.map(service => {
                    const active = workScope.includes(service);
                    return (
                      <button
                        key={service}
                        type="button"
                        onClick={() => toggleService(service)}
                        aria-pressed={active}
                        className={cn(
                          'flex w-full cursor-pointer items-center gap-2.5 rounded-xl border px-3 py-2 text-left text-sm font-medium transition-all',
                          active
                            ? 'border-[var(--brand)] bg-[var(--brand-soft)] text-[color:var(--brand-ink)] shadow-2xs ring-1 ring-[var(--brand-ring)]'
                            : 'border-slate-300/90 bg-slate-50/40 text-slate-700 hover:border-slate-400 hover:bg-white hover:text-slate-900',
                        )}
                      >
                        <span
                          className={cn(
                            'flex h-4.5 w-4.5 shrink-0 items-center justify-center rounded-[5px] border transition-colors',
                            active
                              ? 'border-[var(--brand)] bg-[var(--brand)] text-white'
                              : 'border-slate-300 bg-white',
                          )}
                        >
                          {active && <Check className="h-3 w-3" strokeWidth={3} />}
                        </span>
                        <span className="truncate">{service}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <FieldLabel htmlFor="due_date" required>
                  Due Date
                </FieldLabel>
                <input
                  type="date"
                  name="due_date"
                  id="due_date"
                  defaultValue={project.due_date?.split('T')[0]}
                  onChange={handleValuesChange}
                  required
                  className={cn(FIELD_INPUT_CLASS, 'mt-1.5')}
                />
              </div>

              {(categoryCfg.showEventDate || project.taping_date) && (
                <div>
                  <FieldLabel htmlFor="taping_date" hint="(optional)">
                    {categoryCfg.eventDateLabel}
                  </FieldLabel>
                  <input
                    type="date"
                    name="taping_date"
                    id="taping_date"
                    defaultValue={project.taping_date ? project.taping_date.split('T')[0] : ''}
                    onChange={handleValuesChange}
                    className={cn(FIELD_INPUT_CLASS, 'mt-1.5')}
                  />
                </div>
              )}

              {(categoryCfg.showRequesterField || project.requester_name) &&
                (() => {
                  const isCustomUnitMode =
                    useCustomUnit ||
                    (Boolean(requesterValue) && !masterLists.universityUnits.includes(requesterValue));
                  return (
                    <div className="space-y-3 md:col-span-2">
                      <div>
                        <FieldLabel htmlFor="edit_university_unit_select" hint="(optional)">
                          {categoryCfg.requesterLabel}
                        </FieldLabel>
                        <SearchableSelect
                          id="edit_university_unit_select"
                          name={isCustomUnitMode ? undefined : 'requester_name'}
                          value={isCustomUnitMode ? '' : requesterValue}
                          onChange={val => {
                            setUseCustomUnit(false);
                            setRequesterValue(val);
                            handleValuesChange();
                          }}
                          options={masterLists.universityUnits.map(unit => ({
                            value: unit,
                            label: unit,
                          }))}
                          placeholder={
                            isCustomUnitMode
                              ? 'Custom unit / contact name (see below)'
                              : 'None / Select university unit…'
                          }
                          searchPlaceholder="Search university units…"
                          clearable
                          footerAction={{
                            label: 'Other (type manually)…',
                            icon: <Pencil className="h-3.5 w-3.5 text-[color:var(--brand)]" />,
                            onClick: () => {
                              setUseCustomUnit(true);
                              if (masterLists.universityUnits.includes(requesterValue)) {
                                setRequesterValue('');
                              }
                              handleValuesChange();
                            },
                          }}
                          className="mt-1.5"
                        />
                      </div>

                      {isCustomUnitMode && (
                        <div>
                          <FieldLabel htmlFor="requester_name">Custom Unit / Contact Name</FieldLabel>
                          <input
                            type="text"
                            name="requester_name"
                            id="requester_name"
                            value={requesterValue}
                            placeholder={categoryCfg.requesterPlaceholder}
                            onChange={e => {
                              setRequesterValue(e.target.value);
                              handleValuesChange();
                            }}
                            className={cn(FIELD_INPUT_CLASS, 'mt-1.5')}
                          />
                        </div>
                      )}
                    </div>
                  );
                })()}

              <div className="md:col-span-2">
                <FieldLabel htmlFor="project_folder_url">Project Folder Link</FieldLabel>
                <div className="relative mt-1.5">
                  <Link2
                    aria-hidden
                    className="pointer-events-none absolute left-3.5 top-1/2 h-4.5 w-4.5 -translate-y-1/2 text-slate-400"
                  />
                  <input
                    type="text"
                    name="project_folder_url"
                    id="project_folder_url"
                    defaultValue={project.project_folder_url || ''}
                    onChange={handleValuesChange}
                    className={cn(FIELD_INPUT_CLASS, 'pl-11')}
                    placeholder="https://…"
                  />
                </div>
              </div>

              <div>
                <FieldLabel
                  htmlFor="faculty_id"
                  required={categoryCfg.requireAcademicUnit}
                  hint={!categoryCfg.requireAcademicUnit ? '(optional)' : undefined}
                >
                  Faculty
                </FieldLabel>
                <SearchableSelect
                  id="faculty_id"
                  name="faculty_id"
                  required={categoryCfg.requireAcademicUnit}
                  clearable={!categoryCfg.requireAcademicUnit}
                  value={selectedFaculty}
                  onChange={nextFac => {
                    setSelectedFaculty(nextFac);
                    setSelectedProdi('');
                    if (nextFac && selectedLecturerId) {
                      const facNum = parseInt(nextFac, 10);
                      const current = lecturerDirectory.find(l => String(l.id) === selectedLecturerId);
                      if (current && !current.faculty_ids.includes(facNum)) {
                        setSelectedLecturerId('');
                      }
                    }
                    handleValuesChange();
                  }}
                  options={masterLists.faculties.map(item => ({
                    value: String(item.id),
                    label: item.name,
                  }))}
                  placeholder={
                    categoryCfg.requireAcademicUnit ? 'Select faculty…' : 'None / University-wide'
                  }
                  searchPlaceholder="Search faculties…"
                  className="mt-1.5"
                />
              </div>

              <div>
                <FieldLabel
                  htmlFor="prodi_id"
                  required={categoryCfg.requireAcademicUnit}
                  hint={!categoryCfg.requireAcademicUnit ? '(optional)' : undefined}
                >
                  Study Program
                </FieldLabel>
                <SearchableSelect
                  id="prodi_id"
                  name="prodi_id"
                  required={categoryCfg.requireAcademicUnit}
                  clearable={!categoryCfg.requireAcademicUnit}
                  disabled={!selectedFaculty}
                  value={selectedProdi}
                  onChange={val => {
                    setSelectedProdi(val);
                    handleValuesChange();
                  }}
                  options={prodiOptions}
                  placeholder={!selectedFaculty ? 'Select a faculty first' : 'Select a program…'}
                  searchPlaceholder="Search study programs…"
                  className="mt-1.5"
                />
              </div>

              <div className="md:col-span-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <FieldLabel
                    htmlFor="lecturer_id"
                    required={categoryCfg.requireAcademicUnit}
                    hint={!categoryCfg.requireAcademicUnit ? '(optional)' : undefined}
                  >
                    {selectedFaculty || categoryCfg.requireAcademicUnit
                      ? 'Lecturer'
                      : 'Requested By / Contact Person'}
                  </FieldLabel>
                  <button
                    type="button"
                    onClick={() => {
                      setModalInitialName('');
                      setIsLecturerModalOpen(true);
                    }}
                    className={BRAND_GHOST_BUTTON_CLASS}
                  >
                    <PlusCircle className="h-4 w-4" />
                    {selectedFaculty || categoryCfg.requireAcademicUnit
                      ? 'New Lecturer'
                      : 'New Contact'}
                  </button>
                </div>
                <LecturerCombobox
                  id="lecturer_id"
                  name="lecturer_id"
                  entityLabel={
                    selectedFaculty || categoryCfg.requireAcademicUnit ? 'lecturer' : 'person'
                  }
                  lecturers={lecturerDirectory.filter(
                    l => l.is_active !== false || String(l.id) === selectedLecturerId,
                  )}
                  selectedFacultyId={selectedFaculty ? parseInt(selectedFaculty, 10) : null}
                  selectedFacultyName={
                    masterLists.faculties.find(f => String(f.id) === selectedFaculty)?.name
                  }
                  selectedUnitId={selectedUnitObj?.id ?? null}
                  selectedUnitName={selectedUnitObj?.name}
                  value={selectedLecturerId}
                  onChange={val => {
                    setSelectedLecturerId(val);
                    handleValuesChange();
                  }}
                  onLinkAndSelect={handleLinkAndSelectLecturer}
                  onCreateNew={initial => {
                    setModalInitialName(initial);
                    setIsLecturerModalOpen(true);
                  }}
                  required={categoryCfg.requireAcademicUnit}
                  disabled={categoryCfg.requireAcademicUnit && !selectedFaculty && !selectedLecturerId}
                  className="mt-1.5"
                />
              </div>

              <div className="md:col-span-2">
                <FieldLabel htmlFor="notes">Notes</FieldLabel>
                <textarea
                  name="notes"
                  id="notes"
                  defaultValue={project.notes || ''}
                  onChange={handleValuesChange}
                  rows={3}
                  className={cn(FIELD_INPUT_CLASS, 'mt-1.5 resize-y')}
                />
              </div>

              {isGraphicDesignActive && (
                <div className="space-y-4 rounded-xl border border-violet-200/80 bg-violet-50/30 p-4 md:col-span-2">
                  <input type="hidden" name="design_fields_present" value="1" />
                  {selectedDesignTypes.map(t => (
                    <input key={t} type="hidden" name="design_types" value={t} />
                  ))}

                  <div className="flex items-center gap-2 text-sm font-semibold text-violet-900">
                    <Palette className="h-4 w-4 text-violet-600" />
                    Graphic Design Details
                  </div>

                  <div>
                    <FieldLabel hint="(select all that apply)">Design Type</FieldLabel>
                    <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2 md:grid-cols-3">
                      {allDesignTypeOptions.map(typeName => {
                        const active = selectedDesignTypes.includes(typeName);
                        return (
                          <button
                            key={typeName}
                            type="button"
                            onClick={() => toggleDesignType(typeName)}
                            aria-pressed={active}
                            className={cn(
                              'flex w-full cursor-pointer items-center gap-2.5 rounded-xl border px-3 py-2 text-left text-sm font-medium transition-all',
                              active
                                ? 'border-[var(--brand)] bg-[var(--brand-soft)] text-[color:var(--brand-ink)] shadow-2xs ring-1 ring-[var(--brand-ring)]'
                                : 'border-slate-300/90 bg-white text-slate-700 hover:border-slate-400',
                            )}
                          >
                            <span
                              className={cn(
                                'flex h-4.5 w-4.5 shrink-0 items-center justify-center rounded-[5px] border transition-colors',
                                active
                                  ? 'border-[var(--brand)] bg-[var(--brand)] text-white'
                                  : 'border-slate-300 bg-white',
                              )}
                            >
                              {active && <Check className="h-3 w-3" strokeWidth={3} />}
                            </span>
                            <span className="truncate">{typeName}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                    <div className="sm:col-span-2">
                      <FieldLabel htmlFor="edit_design_target_channel">Platform / Placement</FieldLabel>
                      <input
                        type="text"
                        name="design_target_channel"
                        id="edit_design_target_channel"
                        defaultValue={project.design_specs?.target_channel ?? ''}
                        onChange={handleValuesChange}
                        placeholder="e.g. Instagram, Email, Campus TV"
                        className={cn(FIELD_INPUT_CLASS, 'mt-1.5 bg-white')}
                      />
                    </div>
                    <div>
                      <FieldLabel htmlFor="edit_design_deliverable_count">Designs / Variants</FieldLabel>
                      <input
                        type="number"
                        min={1}
                        max={100}
                        name="design_deliverable_count"
                        id="edit_design_deliverable_count"
                        defaultValue={project.design_specs?.deliverable_count ?? ''}
                        onChange={handleValuesChange}
                        className={cn(FIELD_INPUT_CLASS, 'mt-1.5 bg-white')}
                      />
                    </div>
                  </div>

                  <div>
                    <FieldLabel htmlFor="edit_design_copy_notes">Key Text / Design Brief</FieldLabel>
                    <textarea
                      name="design_copy_notes"
                      id="edit_design_copy_notes"
                      rows={2}
                      defaultValue={project.design_specs?.copy_notes ?? ''}
                      onChange={handleValuesChange}
                      className={cn(FIELD_INPUT_CLASS, 'mt-1.5 resize-y bg-white')}
                    />
                  </div>
                </div>
              )}

              {/* Category-Specific Brief (Workshop / Event Documentation / Podcast / Social Media) */}
              {isCategoryBriefActive && (
                <div
                  className={cn(
                    'space-y-4 rounded-xl border p-4 md:col-span-2',
                    category === 'Workshop'
                      ? 'border-sky-200/80 bg-sky-50/40'
                      : category === 'Podcast'
                        ? 'border-purple-200/80 bg-purple-50/40'
                        : category === 'Social Media'
                          ? 'border-cyan-200/80 bg-cyan-50/40'
                          : 'border-slate-200 bg-slate-50/70',
                  )}
                >
                  <input type="hidden" name="category_specs_present" value="1" />
                  <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-slate-800">
                    {category === 'Workshop' && <Presentation className="h-4 w-4 text-sky-600" />}
                    {category === 'Event Documentation' && (
                      <Camera className="h-4 w-4 text-slate-600" />
                    )}
                    {category === 'Podcast' && <Mic className="h-4 w-4 text-purple-600" />}
                    {category === 'Social Media' && <Share2 className="h-4 w-4 text-cyan-600" />}
                    <span>{category} Brief</span>
                  </div>

                  {category === 'Workshop' && (
                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                      <div>
                        <FieldLabel htmlFor="cat_venue_or_link">Venue / Online Link</FieldLabel>
                        <input
                          type="text"
                          name="cat_venue_or_link"
                          id="cat_venue_or_link"
                          defaultValue={project.category_specs?.venue_or_link ?? ''}
                          onChange={handleValuesChange}
                          placeholder="e.g. Room B302 or Zoom / Teams link"
                          className={cn(FIELD_INPUT_CLASS, 'mt-1.5 bg-white')}
                        />
                      </div>
                      <div>
                        <FieldLabel htmlFor="cat_event_time">Session Time</FieldLabel>
                        <input
                          type="text"
                          name="cat_event_time"
                          id="cat_event_time"
                          defaultValue={project.category_specs?.event_time ?? ''}
                          onChange={handleValuesChange}
                          placeholder="e.g. 09:00 – 12:00 WIB"
                          className={cn(FIELD_INPUT_CLASS, 'mt-1.5 bg-white')}
                        />
                      </div>
                      <div>
                        <FieldLabel htmlFor="cat_speaker_or_host">Speaker / Trainer</FieldLabel>
                        <input
                          type="text"
                          name="cat_speaker_or_host"
                          id="cat_speaker_or_host"
                          defaultValue={project.category_specs?.speaker_or_host ?? ''}
                          onChange={handleValuesChange}
                          placeholder="e.g. Dr. Jane Doe / CTL Team"
                          className={cn(FIELD_INPUT_CLASS, 'mt-1.5 bg-white')}
                        />
                      </div>
                      <div>
                        <FieldLabel htmlFor="cat_expected_participants">
                          Target Audience / Est. Participants
                        </FieldLabel>
                        <input
                          type="text"
                          name="cat_expected_participants"
                          id="cat_expected_participants"
                          defaultValue={project.category_specs?.expected_participants ?? ''}
                          onChange={handleValuesChange}
                          placeholder="e.g. Faculty of Nursing lecturers (~40 pax)"
                          className={cn(FIELD_INPUT_CLASS, 'mt-1.5 bg-white')}
                        />
                      </div>
                      <div className="sm:col-span-2">
                        <FieldLabel htmlFor="cat_materials_url">Materials / Slides URL</FieldLabel>
                        <input
                          type="url"
                          name="cat_materials_url"
                          id="cat_materials_url"
                          defaultValue={project.category_specs?.materials_url ?? ''}
                          onChange={handleValuesChange}
                          placeholder="https://…"
                          className={cn(FIELD_INPUT_CLASS, 'mt-1.5 bg-white')}
                        />
                      </div>
                    </div>
                  )}

                  {category === 'Event Documentation' && (
                    <div className="space-y-4">
                      <div>
                        <FieldLabel>Coverage Type</FieldLabel>
                        <div className="mt-2 flex flex-wrap gap-2">
                          {selectedCoverageTypes.map(t => (
                            <input key={t} type="hidden" name="cat_coverage_types" value={t} />
                          ))}
                          {EVENT_COVERAGE_OPTIONS.map(opt => {
                            const active = selectedCoverageTypes.includes(opt);
                            return (
                              <button
                                key={opt}
                                type="button"
                                onClick={() => toggleCoverageType(opt)}
                                className={cn(
                                  'inline-flex cursor-pointer items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors',
                                  active
                                    ? 'border-[var(--brand)] bg-[var(--brand-soft)] text-[color:var(--brand-ink)]'
                                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50',
                                )}
                              >
                                {active && <Check className="h-3.5 w-3.5" />}
                                {opt}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                        <div>
                          <FieldLabel htmlFor="cat_venue_or_link">Venue / Location</FieldLabel>
                          <input
                            type="text"
                            name="cat_venue_or_link"
                            id="cat_venue_or_link"
                            defaultValue={project.category_specs?.venue_or_link ?? ''}
                            onChange={handleValuesChange}
                            placeholder="e.g. Grand Chapel / MYC"
                            className={cn(FIELD_INPUT_CLASS, 'mt-1.5 bg-white')}
                          />
                        </div>
                        <div>
                          <FieldLabel htmlFor="cat_event_time">Event Time</FieldLabel>
                          <input
                            type="text"
                            name="cat_event_time"
                            id="cat_event_time"
                            defaultValue={project.category_specs?.event_time ?? ''}
                            onChange={handleValuesChange}
                            placeholder="e.g. 08:00 – 15:00 WIB"
                            className={cn(FIELD_INPUT_CLASS, 'mt-1.5 bg-white')}
                          />
                        </div>
                        <div>
                          <FieldLabel htmlFor="cat_onsite_pic">On-Site PIC / Contact</FieldLabel>
                          <input
                            type="text"
                            name="cat_onsite_pic"
                            id="cat_onsite_pic"
                            defaultValue={project.category_specs?.onsite_pic ?? ''}
                            onChange={handleValuesChange}
                            placeholder="Name & WhatsApp"
                            className={cn(FIELD_INPUT_CLASS, 'mt-1.5 bg-white')}
                          />
                        </div>
                      </div>
                    </div>
                  )}

                  {category === 'Podcast' && (
                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                      <div>
                        <FieldLabel htmlFor="cat_episode_label">Episode / Series</FieldLabel>
                        <input
                          type="text"
                          name="cat_episode_label"
                          id="cat_episode_label"
                          defaultValue={project.category_specs?.episode_label ?? ''}
                          onChange={handleValuesChange}
                          placeholder="e.g. Season 2 · Episode 4"
                          className={cn(FIELD_INPUT_CLASS, 'mt-1.5 bg-white')}
                        />
                      </div>
                      <div>
                        <FieldLabel htmlFor="cat_podcast_format">Format</FieldLabel>
                        <select
                          name="cat_podcast_format"
                          id="cat_podcast_format"
                          defaultValue={project.category_specs?.podcast_format ?? ''}
                          onChange={handleValuesChange}
                          className={cn(FIELD_INPUT_CLASS, 'mt-1.5 bg-white')}
                        >
                          <option value="">Select format…</option>
                          {PODCAST_FORMAT_OPTIONS.map(f => (
                            <option key={f} value={f}>
                              {f}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <FieldLabel htmlFor="cat_speaker_or_host">Host</FieldLabel>
                        <input
                          type="text"
                          name="cat_speaker_or_host"
                          id="cat_speaker_or_host"
                          defaultValue={project.category_specs?.speaker_or_host ?? ''}
                          onChange={handleValuesChange}
                          placeholder="Podcast host name"
                          className={cn(FIELD_INPUT_CLASS, 'mt-1.5 bg-white')}
                        />
                      </div>
                      <div>
                        <FieldLabel htmlFor="cat_guests">Guest(s)</FieldLabel>
                        <input
                          type="text"
                          name="cat_guests"
                          id="cat_guests"
                          defaultValue={project.category_specs?.guests ?? ''}
                          onChange={handleValuesChange}
                          placeholder="Guest speaker(s)"
                          className={cn(FIELD_INPUT_CLASS, 'mt-1.5 bg-white')}
                        />
                      </div>
                      <div className="sm:col-span-2">
                        <FieldLabel htmlFor="cat_venue_or_link">Studio / Recording Setup</FieldLabel>
                        <input
                          type="text"
                          name="cat_venue_or_link"
                          id="cat_venue_or_link"
                          defaultValue={project.category_specs?.venue_or_link ?? ''}
                          onChange={handleValuesChange}
                          placeholder="e.g. CTL Podcast Studio / Remote Riverside"
                          className={cn(FIELD_INPUT_CLASS, 'mt-1.5 bg-white')}
                        />
                      </div>
                    </div>
                  )}

                  {category === 'Social Media' && (
                    <div className="space-y-4">
                      <div>
                        <FieldLabel>Target Platforms</FieldLabel>
                        <div className="mt-2 flex flex-wrap gap-2">
                          {selectedPlatforms.map(p => (
                            <input key={p} type="hidden" name="cat_platforms" value={p} />
                          ))}
                          {SOCIAL_PLATFORM_OPTIONS.map(opt => {
                            const active = selectedPlatforms.includes(opt);
                            return (
                              <button
                                key={opt}
                                type="button"
                                onClick={() => togglePlatform(opt)}
                                className={cn(
                                  'inline-flex cursor-pointer items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors',
                                  active
                                    ? 'border-cyan-600 bg-cyan-100/80 text-cyan-950'
                                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50',
                                )}
                              >
                                {active && <Check className="h-3.5 w-3.5" />}
                                {opt}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                      <div>
                        <FieldLabel htmlFor="cat_campaign_brief">
                          Caption / Campaign Brief
                        </FieldLabel>
                        <textarea
                          name="cat_campaign_brief"
                          id="cat_campaign_brief"
                          rows={2}
                          defaultValue={project.category_specs?.campaign_brief ?? ''}
                          onChange={handleValuesChange}
                          placeholder="Key message, call-to-action, hashtags, or posting notes…"
                          className={cn(FIELD_INPUT_CLASS, 'mt-1.5 resize-y bg-white')}
                        />
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>

            <div className="mt-6 flex items-center justify-end gap-3 border-t border-slate-200/80 pt-5">
              <button
                type="button"
                onClick={handleCancel}
                className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 transition-colors hover:bg-slate-50"
              >
                Cancel
              </button>
              <SubmitButton
                className={cn(BRAND_BUTTON_CLASS, 'px-4 py-2 text-sm')}
                pendingText="Saving…"
                disabled={!isDirty}
              >
                Save Changes
              </SubmitButton>
            </div>
          </form>

          {userRole === 'Admin' && (
            <div className="mt-6 rounded-xl border border-red-200 bg-red-50/60 p-4">
              <form action={deleteAction}>
                <input type="hidden" name="projectId" value={project.id} />
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div>
                    <h3 className="text-sm font-semibold text-red-800">Danger Zone</h3>
                    <p className="mt-0.5 text-xs text-red-700/90">
                      Permanently delete this project and all of its videos. This cannot be undone.
                    </p>
                  </div>
                  <button
                    type="submit"
                    onClick={e => {
                      if (
                        !confirm(
                          'Are you sure you want to permanently delete this entire project and all its videos?',
                        )
                      ) {
                        e.preventDefault();
                      }
                    }}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-red-600 px-3.5 py-2 text-sm font-semibold text-white shadow-2xs transition-colors hover:bg-red-700"
                  >
                    <Trash2 className="h-4 w-4" />
                    Delete Project
                  </button>
                </div>
                {deleteState?.error && (
                  <p className="mt-2 text-xs font-medium text-red-700">{deleteState.error}</p>
                )}
              </form>
            </div>
          )}
        </FormSectionCard>

        <ConfirmationModal
          isOpen={showConfirm}
          onClose={() => setShowConfirm(false)}
          onConfirm={resetForm}
          title="Unsaved Changes"
          description="You have unsaved changes. Discard?"
          variant="warning"
          confirmText="Discard"
        />

        {isLecturerModalOpen && (
          <AddLecturerModal
            faculties={masterLists.faculties}
            universityUnits={masterLists.universityUnitOptions}
            defaultFacultyId={selectedFaculty || undefined}
            defaultUnitId={selectedUnitObj ? String(selectedUnitObj.id) : undefined}
            entityMode={
              selectedFaculty || categoryCfg.requireAcademicUnit ? 'lecturer' : 'contact'
            }
            initialName={modalInitialName}
            onClose={() => {
              setIsLecturerModalOpen(false);
              setModalInitialName('');
            }}
            onLecturerAdded={added => {
              if (added) {
                upsertDirectoryLecturer(added);
                setSelectedLecturerId(String(added.id));
                setIsDirty(true);
              }
            }}
          />
        )}
      </>
    );
  }

  // --- COMPACT READ-ONLY VIEW ---
  const resolvedFacultyName =
    project.faculties?.name ?? project.prodi?.faculties?.name ?? null;
  const missingAcademicOrUnit =
    !resolvedFacultyName && !project.prodi?.name && !project.requester_name?.trim();
  const showAcademicFields =
    Boolean(resolvedFacultyName || project.prodi?.name) ||
    (categoryCfg.requireAcademicUnit && !project.requester_name);

  return (
    <FormSectionCard
      icon={<FileText className="h-4.5 w-4.5" />}
      title="Project Details"
      accent="brand"
      compact
      action={
        <div className="flex flex-wrap items-center gap-3">
          {statusControl}
          <button
            type="button"
            onClick={() => setIsEditing(true)}
            className={BRAND_GHOST_BUTTON_CLASS}
          >
            <Pencil className="h-3.5 w-3.5" />
            Edit Details
          </button>
        </div>
      }
    >
      {missingAcademicOrUnit && (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2.5 rounded-xl border border-amber-200 bg-amber-50/90 px-3.5 py-2.5 text-xs text-amber-950">
          <span className="font-medium">
            Missing Faculty / Study Program or University Unit — please complete this so reports and filters stay accurate.
          </span>
          <button
            type="button"
            onClick={() => setIsEditing(true)}
            className="shrink-0 cursor-pointer rounded-lg border border-amber-300 bg-white px-2.5 py-1 text-[11.5px] font-semibold text-amber-900 transition-colors hover:bg-amber-100/70"
          >
            Complete details
          </button>
        </div>
      )}
      <dl className="grid grid-cols-2 gap-x-6 gap-y-4 sm:grid-cols-3">
        <CompactDetail label="Requested" value={formatDate(project.created_at)} />
        <CompactDetail label="Due Date" value={formatDate(project.due_date)} />
        <CompactDetail label="Term" value={project.terms?.name} />
        {project.taping_date && (
          <CompactDetail
            label={categoryCfg.eventDateLabel}
            value={formatDate(project.taping_date)}
          />
        )}
        {project.requester_name && (
          <CompactDetail label={categoryCfg.requesterLabel} value={project.requester_name} />
        )}
        {showAcademicFields ? (
          <>
            <CompactDetail label="Faculty" value={resolvedFacultyName} />
            {(project.prodi?.name || categoryCfg.requireAcademicUnit) && (
              <CompactDetail label="Study Program" value={project.prodi?.name} />
            )}
            <CompactDetail label="Lecturer" value={project.lecturers?.name} />
          </>
        ) : (
          project.lecturers?.name && (
            <CompactDetail label="Contact Person" value={project.lecturers.name} />
          )
        )}
      </dl>

      {((project.design_types && project.design_types.length > 0) ||
        (project.design_specs && Object.keys(project.design_specs).length > 0)) && (
        <div className="mt-4 rounded-xl border border-violet-200/80 bg-violet-50/35 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-violet-900">
              <Palette className="h-3.5 w-3.5 text-violet-600" />
              Graphic Design Brief
            </span>
            {(project.design_specs?.output_medium || project.design_specs?.deliverable_count) && (
              <span className="text-xs font-medium text-violet-800">
                {[
                  project.design_specs?.output_medium,
                  project.design_specs?.deliverable_count
                    ? `${project.design_specs.deliverable_count} ${
                        project.design_specs.deliverable_count === 1 ? 'design' : 'designs'
                      }`
                    : null,
                ]
                  .filter(Boolean)
                  .join(' · ')}
              </span>
            )}
          </div>

          {project.design_types && project.design_types.length > 0 && (
            <div className="mt-2.5 flex flex-wrap gap-1.5">
              {project.design_types.map(t => (
                <span
                  key={t}
                  className="rounded-md border border-violet-200 bg-white px-2.5 py-0.5 text-xs font-semibold text-violet-800"
                >
                  {t}
                </span>
              ))}
            </div>
          )}

          {(project.design_specs?.dimensions || project.design_specs?.target_channel) && (
            <dl className="mt-3 grid grid-cols-1 gap-x-6 gap-y-2.5 sm:grid-cols-2">
              {project.design_specs?.dimensions && (
                <CompactDetail label="Size / Dimensions" value={project.design_specs.dimensions} />
              )}
              {project.design_specs?.target_channel && (
                <CompactDetail
                  label="Platform / Placement"
                  value={project.design_specs.target_channel}
                />
              )}
            </dl>
          )}

          {project.design_specs?.reference_url && (
            <div className="mt-3 flex items-center gap-2 text-sm">
              <Link2 className="h-4 w-4 shrink-0 text-slate-400" />
              <span className="shrink-0 font-medium text-slate-500">Reference:</span>
              <a
                href={project.design_specs.reference_url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-w-0 items-center gap-1 font-medium text-[color:var(--brand)] hover:underline"
              >
                <span className="truncate">{project.design_specs.reference_url}</span>
                <ExternalLink className="h-3.5 w-3.5 shrink-0" />
              </a>
            </div>
          )}

          {project.design_specs?.copy_notes && (
            <p className="mt-3 whitespace-pre-wrap rounded-lg border border-violet-200/70 bg-white/80 px-3 py-2 text-sm leading-relaxed text-slate-700">
              {project.design_specs.copy_notes}
            </p>
          )}
        </div>
      )}

      {/* Read-only Category Brief Card (Workshop / Event Documentation / Podcast / Social Media) */}
      {isCategoryBriefActive &&
        (() => {
          const cs = project.category_specs;
          const hasAnySpec = Boolean(
            cs &&
              (cs.venue_or_link ||
                cs.event_time ||
                cs.target_audience ||
                cs.expected_participants ||
                cs.speaker_or_host ||
                cs.materials_url ||
                cs.onsite_pic ||
                cs.episode_label ||
                cs.guests ||
                cs.podcast_format ||
                cs.campaign_brief ||
                (cs.coverage_types && cs.coverage_types.length > 0) ||
                (cs.platforms && cs.platforms.length > 0)),
          );
          if (!hasAnySpec) {
            return (
              <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-dashed border-slate-200 bg-slate-50/70 px-4 py-2.5 text-xs text-slate-600">
                <span>No {category.toLowerCase()} brief details filled in yet.</span>
                <button
                  type="button"
                  onClick={() => setIsEditing(true)}
                  className="cursor-pointer font-semibold text-[color:var(--brand)] hover:underline"
                >
                  Add {categoryCfg.shortLabel.toLowerCase()} brief
                </button>
              </div>
            );
          }
          const cardTone =
            category === 'Workshop'
              ? 'border-sky-200/80 bg-sky-50/35'
              : category === 'Podcast'
                ? 'border-purple-200/80 bg-purple-50/35'
                : category === 'Social Media'
                  ? 'border-cyan-200/80 bg-cyan-50/35'
                  : 'border-slate-200 bg-slate-50/70';

          return (
            <div className={cn('mt-4 rounded-xl border p-4', cardTone)}>
              <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-slate-800">
                {category === 'Workshop' && <Presentation className="h-3.5 w-3.5 text-sky-600" />}
                {category === 'Event Documentation' && (
                  <Camera className="h-3.5 w-3.5 text-slate-600" />
                )}
                {category === 'Podcast' && <Mic className="h-3.5 w-3.5 text-purple-600" />}
                {category === 'Social Media' && <Share2 className="h-3.5 w-3.5 text-cyan-600" />}
                <span>{category} Brief</span>
              </div>

              {cs?.coverage_types && cs.coverage_types.length > 0 && (
                <div className="mt-2.5 flex flex-wrap gap-1.5">
                  {cs.coverage_types.map(t => (
                    <span
                      key={t}
                      className="rounded-md border border-slate-200 bg-white px-2.5 py-0.5 text-xs font-semibold text-slate-700"
                    >
                      {t}
                    </span>
                  ))}
                </div>
              )}

              {cs?.platforms && cs.platforms.length > 0 && (
                <div className="mt-2.5 flex flex-wrap gap-1.5">
                  {cs.platforms.map(p => (
                    <span
                      key={p}
                      className="rounded-md border border-cyan-200 bg-white px-2.5 py-0.5 text-xs font-semibold text-cyan-800"
                    >
                      {p}
                    </span>
                  ))}
                </div>
              )}

              <dl className="mt-3 grid grid-cols-1 gap-x-6 gap-y-2.5 sm:grid-cols-2">
                {cs?.episode_label && <CompactDetail label="Episode / Series" value={cs.episode_label} />}
                {cs?.podcast_format && <CompactDetail label="Format" value={cs.podcast_format} />}
                {cs?.speaker_or_host && (
                  <CompactDetail
                    label={category === 'Podcast' ? 'Host' : 'Speaker / Trainer'}
                    value={cs.speaker_or_host}
                  />
                )}
                {cs?.guests && <CompactDetail label="Guest(s)" value={cs.guests} />}
                {cs?.venue_or_link && (
                  <CompactDetail
                    label={category === 'Podcast' ? 'Studio / Setup' : 'Venue / Link'}
                    value={cs.venue_or_link}
                  />
                )}
                {cs?.event_time && <CompactDetail label="Time" value={cs.event_time} />}
                {cs?.expected_participants && (
                  <CompactDetail
                    label="Audience / Participants"
                    value={cs.expected_participants}
                  />
                )}
                {cs?.onsite_pic && <CompactDetail label="On-Site PIC" value={cs.onsite_pic} />}
              </dl>

              {cs?.materials_url && (
                <div className="mt-3 flex items-center gap-2 text-sm">
                  <Link2 className="h-4 w-4 shrink-0 text-slate-400" />
                  <span className="shrink-0 font-medium text-slate-500">Materials:</span>
                  <a
                    href={cs.materials_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex min-w-0 items-center gap-1 font-medium text-[color:var(--brand)] hover:underline"
                  >
                    <span className="truncate">{cs.materials_url}</span>
                    <ExternalLink className="h-3.5 w-3.5 shrink-0" />
                  </a>
                </div>
              )}

              {cs?.campaign_brief && (
                <p className="mt-3 whitespace-pre-wrap rounded-lg border border-cyan-200/70 bg-white/80 px-3 py-2 text-sm leading-relaxed text-slate-700">
                  {cs.campaign_brief}
                </p>
              )}
            </div>
          );
        })()}

      {(project.project_folder_url || project.notes) && (
        <div className="mt-4 space-y-2.5 border-t border-slate-200/80 pt-4">
          {project.project_folder_url && (
            <div className="flex items-center gap-2 text-sm">
              <FolderOpen className="h-4 w-4 shrink-0 text-slate-400" />
              <span className="shrink-0 font-medium text-slate-500">Folder:</span>
              <a
                href={project.project_folder_url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-w-0 items-center gap-1 font-medium text-[color:var(--brand)] hover:underline"
              >
                <span className="truncate">{project.project_folder_url}</span>
                <ExternalLink className="h-3.5 w-3.5 shrink-0" />
              </a>
            </div>
          )}

          {project.notes && (
            <div className="flex items-start gap-2 rounded-xl border border-slate-200/80 bg-slate-50/80 px-3.5 py-2.5 text-sm text-slate-700">
              <StickyNote className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
              <p className="whitespace-pre-wrap leading-relaxed">{project.notes}</p>
            </div>
          )}
        </div>
      )}
    </FormSectionCard>
  );
}
