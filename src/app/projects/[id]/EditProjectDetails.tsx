'use client';

import { useState, useEffect, useTransition, useActionState } from 'react';
import {
  Check,
  ExternalLink,
  FileText,
  FolderOpen,
  Link2,
  Palette,
  Pencil,
  StickyNote,
  Trash2,
} from 'lucide-react';
import { toast } from 'sonner';
import { updateProjectDetails, deleteProject, toggleProjectStatus } from './actions';
import { getLecturersByFaculty } from '@/app/projects/new/actions';
import SubmitButton from '@/components/SubmitButton';
import ConfirmationModal from '@/components/ConfirmationModal';
import { formatDate } from '@/lib/dates';
import {
  CATEGORY_CONFIGS,
  DESIGN_OUTPUT_MEDIA,
  WORK_SERVICE_VALUES,
  getCategoryConfig,
  normalizeCategory,
  normalizeWorkScope,
  type DesignOutputMedium,
  type ProjectCategory,
  type WorkService,
} from '@/lib/project-categories';
import { cn } from '@/lib/utils';
import { type Project as ProjectType, type LecturerOption } from '@/lib/types';
import {
  BRAND_BUTTON_CLASS,
  BRAND_GHOST_BUTTON_CLASS,
  FIELD_INPUT_CLASS,
  FieldLabel,
  FormSectionCard,
  SelectField,
  TYPE,
} from '@/components/projects/FormPrimitives';

type MasterLists = {
  terms: { id: number; name: string }[];
  faculties: { id: number; name: string }[];
  prodi: { id: number; name: string; faculty_id: number }[];
  designTypes: string[];
  universityUnits: string[];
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
  const initialDesignMedium = (project.design_specs?.output_medium ?? '') as DesignOutputMedium | '';

  const [isEditing, setIsEditing] = useState(false);
  const [category, setCategory] = useState<ProjectCategory>(initialCategory);
  const [workScope, setWorkScope] = useState<string[]>(initialScope);
  const [selectedDesignTypes, setSelectedDesignTypes] = useState<string[]>(initialDesignTypes);
  const [designOutputMedium, setDesignOutputMedium] =
    useState<DesignOutputMedium | ''>(initialDesignMedium);
  const [requesterValue, setRequesterValue] = useState(project.requester_name || '');
  const [useCustomUnit, setUseCustomUnit] = useState(
    Boolean(project.requester_name && !masterLists.universityUnits.includes(project.requester_name)),
  );
  const [selectedFaculty, setSelectedFaculty] = useState(
    project.faculty_id ? String(project.faculty_id) : '',
  );
  const [filteredProdi, setFilteredProdi] = useState<{ id: number; name: string }[]>([]);
  const [selectedProdi, setSelectedProdi] = useState(
    project.prodi_id ? String(project.prodi_id) : '',
  );
  const [filteredLecturers, setFilteredLecturers] = useState<LecturerOption[]>([]);
  const [isLoadingLecturers, setIsLoadingLecturers] = useState(false);
  const [isDirty, setIsDirty] = useState(false);
  const [isPendingStatus, startStatusTransition] = useTransition();
  const [showConfirm, setShowConfirm] = useState(false);

  const categoryCfg = getCategoryConfig(category);

  useEffect(() => {
    if (selectedFaculty) {
      setFilteredProdi(masterLists.prodi.filter(p => p.faculty_id === parseInt(selectedFaculty, 10)));
    } else {
      setFilteredProdi([]);
    }
  }, [selectedFaculty, masterLists.prodi]);

  useEffect(() => {
    if (!isEditing) return;
    let cancelled = false;
    async function fetchLecturers() {
      if (selectedFaculty) {
        setIsLoadingLecturers(true);
        const lecturersData = await getLecturersByFaculty(parseInt(selectedFaculty, 10));
        if (!cancelled) {
          setFilteredLecturers(lecturersData);
          setIsLoadingLecturers(false);
        }
      } else {
        setFilteredLecturers([]);
      }
    }
    fetchLecturers();
    return () => {
      cancelled = true;
    };
  }, [selectedFaculty, isEditing]);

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
    setWorkScope(initialScope);
    setSelectedDesignTypes(initialDesignTypes);
    setDesignOutputMedium(initialDesignMedium);
    setRequesterValue(project.requester_name || '');
    setUseCustomUnit(
      Boolean(
        project.requester_name && !masterLists.universityUnits.includes(project.requester_name),
      ),
    );
    setSelectedFaculty(project.faculty_id ? String(project.faculty_id) : '');
    setSelectedProdi(project.prodi_id ? String(project.prodi_id) : '');
  };

  const statusSelectStyle =
    project.status === 'Done'
      ? 'border-emerald-300 bg-emerald-50 text-emerald-800'
      : project.status === 'Pending'
        ? 'border-amber-300 bg-amber-50 text-amber-800'
        : project.status === 'Cancelled'
          ? 'border-red-300 bg-red-50 text-red-800'
          : 'border-slate-300 bg-white text-slate-800';

  const statusControl = (
    <div className="flex items-center gap-2">
      <label htmlFor="project-status-select" className="text-xs font-medium text-slate-500">
        Status
      </label>
      <select
        id="project-status-select"
        value={project.status || 'Active'}
        onChange={e => handleStatusChange(e.target.value as ProjectStatusValue)}
        disabled={isPendingStatus}
        className={cn(
          'rounded-lg border px-2.5 py-1.5 text-sm font-semibold shadow-2xs outline-none transition-colors focus:ring-2 focus:ring-[var(--brand-ring)]',
          statusSelectStyle,
        )}
      >
        <option value="Active">Active</option>
        <option value="Pending">Pending</option>
        <option value="Done">Done</option>
        <option value="Cancelled">Cancelled</option>
      </select>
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
                <SelectField
                  name="project_category"
                  id="project_category"
                  value={category}
                  onChange={e => {
                    setCategory(normalizeCategory(e.target.value));
                    handleValuesChange();
                  }}
                  required
                  className="mt-1.5"
                >
                  {CATEGORY_CONFIGS.map(c => (
                    <option key={c.value} value={c.value}>
                      {c.label}
                    </option>
                  ))}
                </SelectField>
              </div>

              <div>
                <FieldLabel htmlFor="term_id" required>
                  Term
                </FieldLabel>
                <SelectField
                  name="term_id"
                  id="term_id"
                  defaultValue={project.term_id ? String(project.term_id) : ''}
                  onChange={handleValuesChange}
                  required
                  className="mt-1.5"
                >
                  {masterLists.terms.map(item => (
                    <option key={item.id} value={item.id}>
                      {item.name}
                    </option>
                  ))}
                </SelectField>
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

              {(categoryCfg.showRequesterField || project.requester_name) && (
                <div className="space-y-3 md:col-span-2">
                  <div>
                    <FieldLabel htmlFor="edit_university_unit_select" hint="(optional)">
                      {categoryCfg.requesterLabel}
                    </FieldLabel>
                    <SelectField
                      id="edit_university_unit_select"
                      name={useCustomUnit ? undefined : 'requester_name'}
                      value={
                        useCustomUnit
                          ? '__other__'
                          : masterLists.universityUnits.includes(requesterValue)
                            ? requesterValue
                            : requesterValue
                              ? '__other__'
                              : ''
                      }
                      onChange={e => {
                        const val = e.target.value;
                        if (val === '__other__') {
                          setUseCustomUnit(true);
                          if (masterLists.universityUnits.includes(requesterValue)) {
                            setRequesterValue('');
                          }
                        } else {
                          setUseCustomUnit(false);
                          setRequesterValue(val);
                        }
                        handleValuesChange();
                      }}
                      className="mt-1.5"
                    >
                      <option value="">None / Select university unit…</option>
                      {masterLists.universityUnits.map(unit => (
                        <option key={unit} value={unit}>
                          {unit}
                        </option>
                      ))}
                      <option value="__other__">Other (type manually)…</option>
                    </SelectField>
                  </div>

                  {(useCustomUnit ||
                    (Boolean(requesterValue) &&
                      !masterLists.universityUnits.includes(requesterValue))) && (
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
              )}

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
                <SelectField
                  name="faculty_id"
                  id="faculty_id"
                  value={selectedFaculty}
                  onChange={e => {
                    setSelectedFaculty(e.target.value);
                    setSelectedProdi('');
                    handleValuesChange();
                  }}
                  required={categoryCfg.requireAcademicUnit}
                  className="mt-1.5"
                >
                  <option value="">
                    {categoryCfg.requireAcademicUnit ? 'Select faculty…' : 'None / University-wide'}
                  </option>
                  {masterLists.faculties.map(item => (
                    <option key={item.id} value={item.id}>
                      {item.name}
                    </option>
                  ))}
                </SelectField>
              </div>

              <div>
                <FieldLabel
                  htmlFor="prodi_id"
                  required={categoryCfg.requireAcademicUnit}
                  hint={!categoryCfg.requireAcademicUnit ? '(optional)' : undefined}
                >
                  Study Program
                </FieldLabel>
                <SelectField
                  name="prodi_id"
                  id="prodi_id"
                  value={selectedProdi}
                  disabled={!selectedFaculty}
                  onChange={e => {
                    setSelectedProdi(e.target.value);
                    handleValuesChange();
                  }}
                  required={categoryCfg.requireAcademicUnit}
                  className="mt-1.5"
                >
                  <option value="">Select a program…</option>
                  {filteredProdi.map(item => (
                    <option key={item.id} value={item.id}>
                      {item.name}
                    </option>
                  ))}
                </SelectField>
              </div>

              <div className="md:col-span-2">
                <FieldLabel
                  htmlFor="lecturer_id"
                  required={categoryCfg.requireAcademicUnit}
                  hint={!categoryCfg.requireAcademicUnit ? '(optional)' : undefined}
                >
                  Lecturer
                </FieldLabel>
                <SelectField
                  name="lecturer_id"
                  id="lecturer_id"
                  defaultValue={project.lecturer_id ? String(project.lecturer_id) : ''}
                  disabled={!selectedFaculty || isLoadingLecturers}
                  onChange={handleValuesChange}
                  required={categoryCfg.requireAcademicUnit}
                  className="mt-1.5"
                >
                  <option value="">
                    {isLoadingLecturers
                      ? 'Loading…'
                      : !selectedFaculty
                        ? 'Select a faculty first'
                        : 'Select lecturer…'}
                  </option>
                  {filteredLecturers.map(item => (
                    <option key={item.id} value={item.id}>
                      {item.name}
                    </option>
                  ))}
                </SelectField>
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
                  <input type="hidden" name="design_output_medium" value={designOutputMedium} />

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
                      <FieldLabel>Output Medium</FieldLabel>
                      <div className="mt-1.5 grid grid-cols-3 gap-2">
                        {DESIGN_OUTPUT_MEDIA.map(medium => {
                          const active = designOutputMedium === medium;
                          return (
                            <button
                              key={medium}
                              type="button"
                              onClick={() => {
                                setDesignOutputMedium(active ? '' : medium);
                                handleValuesChange();
                              }}
                              aria-pressed={active}
                              className={cn(
                                'cursor-pointer rounded-lg border px-2.5 py-2 text-center text-xs font-semibold transition-all',
                                active
                                  ? 'border-[var(--brand)] bg-[var(--brand-soft)] text-[color:var(--brand-ink)]'
                                  : 'border-slate-300 bg-white text-slate-700 hover:border-slate-400',
                              )}
                            >
                              {medium}
                            </button>
                          );
                        })}
                      </div>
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

                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <div>
                      <FieldLabel htmlFor="edit_design_dimensions">Size / Dimensions</FieldLabel>
                      <input
                        type="text"
                        name="design_dimensions"
                        id="edit_design_dimensions"
                        defaultValue={project.design_specs?.dimensions ?? ''}
                        onChange={handleValuesChange}
                        placeholder="e.g. A3 Portrait, 1080×1080 IG"
                        className={cn(FIELD_INPUT_CLASS, 'mt-1.5 bg-white')}
                      />
                    </div>
                    <div>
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
                  </div>

                  <div>
                    <FieldLabel htmlFor="edit_design_reference_url">Reference / Brand Assets Link</FieldLabel>
                    <input
                      type="text"
                      name="design_reference_url"
                      id="edit_design_reference_url"
                      defaultValue={project.design_specs?.reference_url ?? ''}
                      onChange={handleValuesChange}
                      placeholder="https://…"
                      className={cn(FIELD_INPUT_CLASS, 'mt-1.5 bg-white')}
                    />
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
      </>
    );
  }

  // --- COMPACT READ-ONLY VIEW ---
  const showAcademicFields =
    categoryCfg.requireAcademicUnit ||
    Boolean(project.prodi?.faculties?.name || project.prodi?.name || project.lecturers?.name);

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
        {showAcademicFields && (
          <>
            <CompactDetail label="Faculty" value={project.prodi?.faculties?.name} />
            <CompactDetail label="Study Program" value={project.prodi?.name} />
            <CompactDetail label="Lecturer" value={project.lecturers?.name} />
          </>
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
