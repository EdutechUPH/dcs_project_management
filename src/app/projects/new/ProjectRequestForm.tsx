'use client';

import { useState, useEffect, useMemo, useRef, useActionState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  AlertCircle,
  BookOpen,
  Calendar,
  Camera,
  Check,
  CheckCircle2,
  Clapperboard,
  ClipboardList,
  Film,
  FolderOpen,
  GraduationCap,
  Info,
  Layers,
  Link2,
  Mic,
  Minus,
  Palette,
  Pencil,
  Plus,
  PlusCircle,
  Presentation,
  Share2,
  Trash2,
  UserPlus,
  Users,
} from 'lucide-react';
import { toast } from 'sonner';
import SubmitButton from '@/components/SubmitButton';
import { createProject } from './actions';
import {
  linkLecturerToFaculties,
  linkLecturerToUnits,
} from '@/app/admin/lecturers/actions';
import AddLecturerModal from './AddLecturerModal';
import LecturerCombobox from '@/components/projects/LecturerCombobox';
import { type Option, type ProdiOption, type LecturerDirectoryItem } from '@/lib/types';
import { MAIN_EDITOR_ROLE, PROJECT_ROLES, type ProjectRole } from '@/lib/constants';
import {
  CATEGORY_CONFIGS,
  SERVICE_AUTO_ROLE_RULES,
  WORK_SERVICE_VALUES,
  getCategoryConfig,
  resolveUniqueAutoRoleOwners,
  roleGroupsForCategory,
  shouldShowVideosFor,
  type ProjectCategory,
  type WorkService,
} from '@/lib/project-categories';
import { formatDate } from '@/lib/dates';
import { roleTheme } from '@/lib/roles';
import { cn } from '@/lib/utils';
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
import {
  BRAND_BUTTON_CLASS,
  BRAND_GHOST_BUTTON_CLASS,
  FIELD_INPUT_CLASS,
  FieldLabel,
  FormSectionCard,
} from '@/components/projects/FormPrimitives';

export type TermOption = {
  id: number;
  name: string;
  yearName: string | null;
  isActiveYear: boolean;
  yearOrder: number;
};

type AssignmentDraft = { profileId: string; role: string; autoRole?: ProjectRole };

type DataProps = {
  terms: TermOption[];
  defaultTermId: number | null;
  faculties: Option[];
  prodi: ProdiOption[];
  lecturers: LecturerDirectoryItem[];
  profiles: {
    id: string;
    full_name: string;
    role: string;
    default_project_role?: string | null;
  }[];
  designTypes: string[];
  universityUnits: string[];
  universityUnitOptions: { id: number; name: string }[];
  initialAssignments?: AssignmentDraft[];
};

type FormState = {
  message: string;
  success?: boolean;
};

const initialState: FormState = { message: '' };

const CATEGORY_ICONS: Record<ProjectCategory, React.ComponentType<{ className?: string }>> = {
  'Course Video': GraduationCap,
  'Video Chapel': BookOpen,
  Podcast: Mic,
  Workshop: Presentation,
  'Event Documentation': Camera,
  'Graphic Design': Palette,
  'Social Media': Share2,
  'Other DCS Projects': FolderOpen,
};

function getInitials(name: string) {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map(part => part[0])
    .join('')
    .toUpperCase();
}

/** Uniform default video title for every row (including row 1). */
function defaultVideoTitle(courseName: string, index: number) {
  const trimmed = courseName.trim();
  return trimmed ? `${trimmed} - ${index + 1}` : `Video ${index + 1}`;
}

export default function ProjectRequestForm({
  terms,
  defaultTermId,
  faculties,
  prodi,
  lecturers,
  profiles,
  designTypes,
  universityUnits,
  universityUnitOptions,
  initialAssignments = [],
}: DataProps) {
  const [state, formAction] = useActionState(createProject, initialState);
  const router = useRouter();

  useEffect(() => {
    if (state?.success) {
      toast.success(state.message);
      const timeoutId = setTimeout(() => {
        router.push('/');
        router.refresh();
      }, 1000);
      return () => clearTimeout(timeoutId);
    } else if (state?.message && !state.success && state.message !== '') {
      toast.error(state.message);
    }
  }, [state, router]);

  // Category & Services (the two separated axes)
  const [category, setCategory] = useState<ProjectCategory>('Course Video');
  const [workScope, setWorkScope] = useState<WorkService[]>([
    ...getCategoryConfig('Course Video').defaultServices,
  ]);
  const categoryCfg = getCategoryConfig(category);

  // Core project fields
  const [courseName, setCourseName] = useState('');
  const [dueDate, setDueDate] = useState('');
  const [eventDate, setEventDate] = useState('');
  const [selectedTermId, setSelectedTermId] = useState(
    defaultTermId ? String(defaultTermId) : '',
  );
  const [requesterName, setRequesterName] = useState('');
  const [useCustomUnit, setUseCustomUnit] = useState(false);

  // Academic unit cascade vs. Non-faculty unit toggle (for non-course categories)
  const [requesterMode, setRequesterMode] = useState<'ctl' | 'unit' | 'faculty'>('unit');
  const [selectedFaculty, setSelectedFaculty] = useState('');
  const [filteredProdi, setFilteredProdi] = useState<ProdiOption[]>([]);
  const [selectedProdi, setSelectedProdi] = useState('');
  const [lecturerDirectory, setLecturerDirectory] = useState<LecturerDirectoryItem[]>(lecturers);
  const [selectedLecturerId, setSelectedLecturerId] = useState('');
  const [modalInitialName, setModalInitialName] = useState('');
  const [modalEntityMode, setModalEntityMode] = useState<'lecturer' | 'contact'>('lecturer');

  // Videos
  const [videoCount, setVideoCount] = useState<number | ''>(1);
  const [videoTitles, setVideoTitles] = useState<string[]>([defaultVideoTitle('', 0)]);
  const [showVideosForDesign, setShowVideosForDesign] = useState(false);
  const prevCourseNameRef = useRef('');

  // Graphic Design details (shown right beneath Category & Services when Graphic Design is active)
  const [selectedDesignTypes, setSelectedDesignTypes] = useState<string[]>([]);
  const [designDeliverableCount, setDesignDeliverableCount] = useState<string>('1');
  const [designTargetChannel, setDesignTargetChannel] = useState('');
  const [designCopyNotes, setDesignCopyNotes] = useState('');

  const toggleDesignType = (name: string) => {
    setSelectedDesignTypes(prev =>
      prev.includes(name) ? prev.filter(t => t !== name) : [...prev, name],
    );
  };

  // Sole specialists (roles held by EXACTLY ONE staff member via `profiles.default_project_role`)
  const uniqueAutoOwners = useMemo(() => resolveUniqueAutoRoleOwners(profiles), [profiles]);

  const syncAutoAssignments = (
    current: AssignmentDraft[],
    nextScope: readonly WorkService[],
    dismissed: ReadonlySet<ProjectRole>,
  ): AssignmentDraft[] => {
    const scopeSet = new Set<WorkService>(nextScope);
    // Keep all manual rows + any auto rows whose trigger services are still selected
    const kept = current.filter(a => {
      if (!a.autoRole) return true;
      const rule = SERVICE_AUTO_ROLE_RULES.find(r => r.role === a.autoRole);
      return Boolean(rule && rule.triggerServices.some(s => scopeSet.has(s)));
    });
    // Add sole specialists for newly triggered services (unless dismissed or role already assigned)
    const next = [...kept];
    for (const rule of SERVICE_AUTO_ROLE_RULES) {
      const ownerId = uniqueAutoOwners.get(rule.role);
      if (!ownerId || dismissed.has(rule.role)) continue;
      if (!rule.triggerServices.some(s => scopeSet.has(s))) continue;
      if (!next.some(a => a.role === rule.role)) {
        next.push({ profileId: ownerId, role: rule.role, autoRole: rule.role });
      }
    }
    return next;
  };

  // Team assignments: signed-in Instructional Designer + sole specialists matching active services
  const [dismissedAutoRoles, setDismissedAutoRoles] = useState<Set<ProjectRole>>(() => new Set());
  const [assignments, setAssignments] = useState<AssignmentDraft[]>(() =>
    syncAutoAssignments(
      initialAssignments,
      getCategoryConfig('Course Video').defaultServices,
      new Set(),
    ),
  );

  // Modal state
  const [isModalOpen, setIsModalOpen] = useState(false);

  // Switching category updates default services, requester hint, video count, and auto-specialists
  const handleCategoryChange = (nextCategory: ProjectCategory) => {
    if (nextCategory === category) return;
    const nextCfg = getCategoryConfig(nextCategory);
    const nextServices = [...nextCfg.defaultServices];
    setCategory(nextCategory);
    setWorkScope(nextServices);
    setAssignments(prev => syncAutoAssignments(prev, nextServices, dismissedAutoRoles));

    // Ensure non-course projects always default to the active term for term KPI reports
    if (!selectedTermId && defaultTermId) {
      setSelectedTermId(String(defaultTermId));
    }

    // Pre-fill default requester (e.g. Chapel Department for Video Chapel, CTL for Social Media)
    if (nextCfg.defaultRequester && (!requesterName || requesterName === categoryCfg.defaultRequester)) {
      setRequesterName(nextCfg.defaultRequester);
      setUseCustomUnit(false);
    } else if (!nextCfg.defaultRequester && requesterName === categoryCfg.defaultRequester) {
      setRequesterName('');
      setUseCustomUnit(false);
    }

    // Adjust default video count for categories that start with 0 vs 1 videos
    setVideoCount(nextCfg.defaultVideoCount);
    setShowVideosForDesign(false);
    if (nextCfg.requireAcademicUnit) {
      setRequesterMode('faculty');
    } else if (nextCategory === 'Social Media') {
      setRequesterMode('ctl');
      setSelectedFaculty('');
      setSelectedProdi('');
      setSelectedLecturerId('');
    } else {
      setRequesterMode('unit');
      setSelectedFaculty('');
      setSelectedProdi('');
      setSelectedLecturerId('');
    }
  };

  const switchRequesterMode = (mode: 'ctl' | 'unit' | 'faculty') => {
    setRequesterMode(mode);
    if (mode === 'ctl') {
      setSelectedFaculty('');
      setSelectedProdi('');
      setSelectedLecturerId('');
      setRequesterName('CTL');
    } else if (mode === 'unit') {
      setSelectedFaculty('');
      setSelectedProdi('');
      setSelectedLecturerId('');
      if (category === 'Social Media' && requesterName === 'CTL') {
        setRequesterName('');
      }
    } else if (requesterName === categoryCfg.defaultRequester || requesterName === 'CTL') {
      setRequesterName('');
    }
  };

  const toggleService = (service: WorkService) => {
    const exists = workScope.includes(service);
    if (exists && workScope.length === 1) return; // keep at least one service selected
    const next = exists ? workScope.filter(s => s !== service) : [...workScope, service];

    setWorkScope(next);
    setAssignments(prev => syncAutoAssignments(prev, next, dismissedAutoRoles));

    // If user turns on Video Editing / AI Video Editing / Animation on a 0-video project, seed 1 video slot.
    // Conversely, if they uncheck the last video-producing service on a non-video-required category
    // (e.g. switching Social Media from Reel to Graphic Design Post) and the single video title is untouched, clear it to 0.
    const nextNeedsVideo = shouldShowVideosFor(category, next);
    if (!exists && (typeof videoCount !== 'number' || videoCount === 0) && nextNeedsVideo) {
      setVideoCount(1);
    } else if (
      exists &&
      !categoryCfg.videosRequired &&
      !nextNeedsVideo &&
      videoTitles.length === 1 &&
      videoTitles[0] === defaultVideoTitle(courseName, 0)
    ) {
      setVideoCount(0);
    }
  };

  const addAssignment = () => setAssignments(prev => [...prev, { profileId: '', role: '' }]);
  const removeAssignment = (index: number) => {
    const target = assignments[index];
    if (target?.autoRole) {
      setDismissedAutoRoles(prev => {
        const next = new Set(prev);
        next.add(target.autoRole!);
        return next;
      });
    }
    setAssignments(prev => prev.filter((_, i) => i !== index));
  };
  const updateAssignment = (index: number, field: 'profileId' | 'role', value: string) => {
    const target = assignments[index];
    if (target?.autoRole) {
      setDismissedAutoRoles(prev => {
        const next = new Set(prev);
        next.add(target.autoRole!);
        return next;
      });
    }
    setAssignments(prev =>
      prev.map((a, i) => (i === index ? { ...a, [field]: value, autoRole: undefined } : a)),
    );
  };

  // Group profiles by role for the select dropdown (matching AI_README §9)
  const profilesByRole = useMemo(
    () => ({
      dcs: profiles
        .filter(p => p.role === 'Digital Content Specialist')
        .sort((a, b) => a.full_name.trim().localeCompare(b.full_name.trim())),
      id: profiles
        .filter(p => p.role === 'Instructional Designer')
        .sort((a, b) => a.full_name.trim().localeCompare(b.full_name.trim())),
      admin: profiles
        .filter(p => p.role === 'Admin')
        .sort((a, b) => a.full_name.trim().localeCompare(b.full_name.trim())),
    }),
    [profiles],
  );

  // Smart category-aware role groups
  const roleGroups = useMemo(
    () => roleGroupsForCategory(category, PROJECT_ROLES, workScope),
    [category, workScope],
  );

  // Group terms by academic year for optgroup rendering
  const termGroups = useMemo(() => {
    const groups = new Map<string, { label: string; items: TermOption[] }>();
    for (const term of terms) {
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
  }, [terms]);

  // Keep untouched default video titles uniform as courseName or videoCount changes
  useEffect(() => {
    const count = typeof videoCount === 'number' ? videoCount : 0;
    const prevCourse = prevCourseNameRef.current;
    prevCourseNameRef.current = courseName;

    setVideoTitles(prevTitles => {
      const nextTitles = prevTitles.map((title, idx) =>
        title === defaultVideoTitle(prevCourse, idx)
          ? defaultVideoTitle(courseName, idx)
          : title,
      );

      if (count > nextTitles.length) {
        for (let i = nextTitles.length; i < count; i++) {
          nextTitles.push(defaultVideoTitle(courseName, i));
        }
      } else if (count < nextTitles.length) {
        nextTitles.length = count;
      }

      return nextTitles;
    });
  }, [videoCount, courseName]);

  const handleVideoCountChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const value = e.target.value;
    const count = value === '' ? '' : parseInt(value, 10);
    if (
      value === '' ||
      (!isNaN(count as number) && (count as number) >= 0 && (count as number) <= 200)
    ) {
      setVideoCount(count);
    }
  };

  const stepVideoCount = (delta: number) => {
    const current = typeof videoCount === 'number' ? videoCount : 0;
    const next = Math.max(0, Math.min(200, current + delta));
    setVideoCount(next);
  };

  const removeVideoAt = (index: number) => {
    setVideoTitles(prev => prev.filter((_, i) => i !== index));
    setVideoCount(prev => Math.max(0, (typeof prev === 'number' ? prev : videoTitles.length) - 1));
  };

  const handleTitleChange = (index: number, value: string) => {
    setVideoTitles(prev => prev.map((t, i) => (i === index ? value : t)));
  };

  // Faculty → Study Program cascade
  useEffect(() => {
    if (selectedFaculty) {
      setFilteredProdi(prodi.filter(p => p.faculty_id === parseInt(selectedFaculty, 10)));
      setSelectedProdi('');
      setSelectedLecturerId('');
    } else {
      setFilteredProdi([]);
      setSelectedProdi('');
      setSelectedLecturerId('');
    }
  }, [selectedFaculty, prodi]);

  const upsertDirectoryLecturer = (item: LecturerDirectoryItem) => {
    setLecturerDirectory(prev => {
      const exists = prev.some(l => l.id === item.id);
      return exists ? prev.map(l => (l.id === item.id ? item : l)) : [...prev, item];
    });
  };

  // Resolve active University Unit object (for unit-scoped Contact Person picker, including CTL Internal)
  const activeUnitName =
    category === 'Social Media' && requesterMode === 'ctl'
      ? 'Center for Teaching & Learning (CTL)'
      : requesterMode === 'unit'
        ? requesterName
        : '';
  const selectedUnitObj =
    universityUnitOptions.find(u => u.name === activeUnitName) ??
    (category === 'Social Media' && requesterMode === 'ctl'
      ? universityUnitOptions.find(u => u.name.toLowerCase().includes('ctl')) ?? null
      : null);

  const handleLinkAndSelectLecturer = async (lecturer: LecturerDirectoryItem) => {
    const facultyIdNum = selectedFaculty ? parseInt(selectedFaculty, 10) : null;
    if (facultyIdNum && !lecturer.faculty_ids.includes(facultyIdNum)) {
      const res = await linkLecturerToFaculties(lecturer.id, [facultyIdNum]);
      if (res.error || !res.data) {
        toast.error(res.error || 'Could not link lecturer to this faculty.');
        return;
      }
      upsertDirectoryLecturer(res.data);
      const facName = faculties.find(f => f.id === facultyIdNum)?.name;
      toast.success(
        facName
          ? `Linked ${res.data.name} to ${facName}`
          : `Linked ${res.data.name} to selected faculty`,
      );
      setSelectedLecturerId(String(res.data.id));
    } else {
      setSelectedLecturerId(String(lecturer.id));
    }
  };

  const handleLinkAndSelectUnitContact = async (person: LecturerDirectoryItem) => {
    if (selectedUnitObj && !(person.unit_ids ?? []).includes(selectedUnitObj.id)) {
      const res = await linkLecturerToUnits(person.id, [selectedUnitObj.id]);
      if (res.error || !res.data) {
        toast.error(res.error || 'Could not link contact to this unit.');
        return;
      }
      upsertDirectoryLecturer(res.data);
      toast.success(`Linked ${res.data.name} to ${selectedUnitObj.name}`);
      setSelectedLecturerId(String(res.data.id));
    } else {
      setSelectedLecturerId(String(person.id));
    }
  };

  // Derived values for Live Summary & step badges
  const selectedTerm = terms.find(t => String(t.id) === selectedTermId);
  const selectedFacultyObj = faculties.find(f => String(f.id) === selectedFaculty);
  const selectedProdiObj = filteredProdi.find(p => String(p.id) === selectedProdi);
  const selectedLecturerObj = lecturerDirectory.find(l => String(l.id) === selectedLecturerId);

  const filledAssignments = assignments
    .filter(a => a.profileId && a.role)
    .map(a => ({
      ...a,
      profile: profiles.find(p => p.id === a.profileId),
    }));

  const firstMainEditor = filledAssignments.find(a => a.role === MAIN_EDITOR_ROLE)?.profile;
  const videosRelevant = shouldShowVideosFor(category, workScope) || videoTitles.length > 0;
  const isGraphicDesignActive =
    category === 'Graphic Design' || workScope.includes('Graphic Design');
  // Replace Videos with Graphic Design whenever Graphic Design is active without video-producing services
  // (e.g. Graphic Design category, or a Social Media Post/Carousel where Video Editing is unchecked).
  const showVideosCard =
    !isGraphicDesignActive || videosRelevant || showVideosForDesign;

  // Dynamic required checks matching this category's rules
  const requiredChecks = [
    { label: 'Services', done: workScope.length > 0 },
    { label: categoryCfg.titleLabel, done: courseName.trim().length > 0 },
    { label: 'Due date', done: Boolean(dueDate) },
    { label: 'Academic term', done: Boolean(selectedTermId) },
    ...(categoryCfg.requireAcademicUnit
      ? [
          {
            label: 'Academic unit & lecturer',
            done: Boolean(selectedFaculty && selectedProdi && selectedLecturerId),
          },
        ]
      : [
          {
            label: 'University unit or faculty',
            done:
              (category === 'Social Media' && requesterMode === 'ctl') ||
              Boolean(selectedFaculty || requesterName.trim()),
          },
        ]),
    ...(categoryCfg.videosRequired
      ? [
          {
            label: 'Video titles',
            done: videoTitles.length > 0 && videoTitles.every(t => t.trim().length > 0),
          },
        ]
      : []),
  ];
  const completedChecks = requiredChecks.filter(c => c.done).length;
  const allReady = completedChecks === requiredChecks.length;

  const CurrentCategoryIcon = CATEGORY_ICONS[category];

  return (
    <>
      <form action={formAction} className="grid grid-cols-1 items-start gap-8 lg:grid-cols-12">
        {/* LEFT COLUMN — Adaptive Intake Cards */}
        <div className="space-y-6 lg:col-span-8">
          {/* 1. Category & Scope of Work */}
          <FormSectionCard
            icon={<Layers className="h-5 w-5" />}
            title="Project Category & Services"
            description="Choose the type of project, then select all services the team will provide."
            accent="brand"
          >
            <input type="hidden" name="project_category" value={category} />
            {workScope.map(service => (
              <input key={service} type="hidden" name="work_scope" value={service} />
            ))}

            <div className="space-y-6">
              <div>
                <FieldLabel required>Category</FieldLabel>
                {/* Flagship primary category (Course Video) full-width on top + 3×2 grid of non-course CTL categories below */}
                <div className="mt-2.5 space-y-3">
                  {(() => {
                    const primary = CATEGORY_CONFIGS[0];
                    const PrimaryIcon = CATEGORY_ICONS[primary.value];
                    const primarySelected = category === primary.value;
                    return (
                      <button
                        type="button"
                        onClick={() => handleCategoryChange(primary.value)}
                        aria-pressed={primarySelected}
                        className={cn(
                          'group flex w-full cursor-pointer items-center justify-between gap-4 rounded-xl border px-4 py-4.5 text-left transition-all',
                          primarySelected
                            ? 'border-[var(--brand)] bg-[var(--brand-soft)] shadow-xs ring-2 ring-[var(--brand-ring)]'
                            : 'border-slate-300/90 bg-slate-50/40 hover:border-slate-400 hover:bg-white',
                        )}
                      >
                        <div className="flex items-center gap-3.5">
                          <span
                            className={cn(
                              'flex h-11 w-11 shrink-0 items-center justify-center rounded-xl transition-colors',
                              primarySelected
                                ? 'bg-[var(--brand)] text-white shadow-xs'
                                : 'border border-slate-200 bg-white text-slate-600 group-hover:border-slate-300 group-hover:text-slate-900',
                            )}
                          >
                            <PrimaryIcon className="h-5 w-5" />
                          </span>
                          <div>
                            <div className="flex flex-wrap items-center gap-2">
                              <span
                                className={cn(
                                  'text-base font-semibold',
                                  primarySelected ? 'text-[color:var(--brand-ink)]' : 'text-slate-900',
                                )}
                              >
                                {primary.label}
                              </span>
                              <span className="rounded-full border border-slate-200 bg-white/90 px-2 py-0.5 text-[11px] font-medium text-slate-500">
                                Academic Course
                              </span>
                            </div>
                            <p className="mt-0.5 text-xs leading-relaxed text-slate-600">
                              {primary.description}
                            </p>
                          </div>
                        </div>
                        <span
                          className={cn(
                            'flex h-5 w-5 shrink-0 items-center justify-center rounded-full border transition-colors',
                            primarySelected
                              ? 'border-[var(--brand)] bg-[var(--brand)] text-white'
                              : 'border-slate-300 bg-white',
                          )}
                        >
                          {primarySelected && <Check className="h-3 w-3" strokeWidth={3} />}
                        </span>
                      </button>
                    );
                  })()}

                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 xl:grid-cols-3">
                    {CATEGORY_CONFIGS.slice(1, 7).map(option => {
                      const Icon = CATEGORY_ICONS[option.value];
                      const selected = category === option.value;
                      return (
                        <button
                          key={option.value}
                          type="button"
                          onClick={() => handleCategoryChange(option.value)}
                          aria-pressed={selected}
                          title={option.description}
                          className={cn(
                            'group flex w-full cursor-pointer items-center justify-between gap-3 rounded-xl border px-3.5 py-3 text-left transition-all',
                            selected
                              ? 'border-[var(--brand)] bg-[var(--brand-soft)] shadow-xs ring-2 ring-[var(--brand-ring)]'
                              : 'border-slate-300/90 bg-slate-50/40 hover:border-slate-400 hover:bg-white',
                          )}
                        >
                          <div className="flex min-w-0 items-center gap-3">
                            <span
                              className={cn(
                                'flex h-9 w-9 shrink-0 items-center justify-center rounded-xl transition-colors',
                                selected
                                  ? 'bg-[var(--brand)] text-white shadow-xs'
                                  : 'border border-slate-200 bg-white text-slate-600 group-hover:border-slate-300 group-hover:text-slate-900',
                              )}
                            >
                              <Icon className="h-4.5 w-4.5" />
                            </span>
                            <span
                              className={cn(
                                'truncate text-sm font-semibold',
                                selected ? 'text-[color:var(--brand-ink)]' : 'text-slate-900',
                              )}
                            >
                              {option.label}
                            </span>
                          </div>
                          <span
                            className={cn(
                              'flex h-5 w-5 shrink-0 items-center justify-center rounded-full border transition-colors',
                              selected
                                ? 'border-[var(--brand)] bg-[var(--brand)] text-white'
                                : 'border-slate-300 bg-white',
                            )}
                          >
                            {selected && <Check className="h-3 w-3" strokeWidth={3} />}
                          </span>
                        </button>
                      );
                    })}
                  </div>

                  {/* Catch-all one-off DCS category — compact single row so Course Video stays the clear primary hero */}
                  {CATEGORY_CONFIGS.slice(7).map(option => {
                    const Icon = CATEGORY_ICONS[option.value];
                    const selected = category === option.value;
                    return (
                      <button
                        key={option.value}
                        type="button"
                        onClick={() => handleCategoryChange(option.value)}
                        aria-pressed={selected}
                        className={cn(
                          'group flex w-full cursor-pointer items-center justify-between gap-3 rounded-xl border border-dashed px-3.5 py-2.5 text-left transition-all',
                          selected
                            ? 'border-solid border-[var(--brand)] bg-[var(--brand-soft)] shadow-xs ring-2 ring-[var(--brand-ring)]'
                            : 'border-slate-300 bg-slate-50/35 hover:border-slate-400 hover:bg-white',
                        )}
                      >
                        <div className="flex min-w-0 items-center gap-3">
                          <span
                            className={cn(
                              'flex h-8 w-8 shrink-0 items-center justify-center rounded-lg transition-colors',
                              selected
                                ? 'bg-[var(--brand)] text-white shadow-xs'
                                : 'border border-slate-200 bg-white text-slate-500 group-hover:border-slate-300 group-hover:text-slate-800',
                            )}
                          >
                            <Icon className="h-4 w-4" />
                          </span>
                          <div className="flex min-w-0 flex-wrap items-baseline gap-x-2 gap-y-0.5">
                            <span
                              className={cn(
                                'text-sm font-semibold',
                                selected ? 'text-[color:var(--brand-ink)]' : 'text-slate-800',
                              )}
                            >
                              {option.label}
                            </span>
                            <span className="truncate text-xs text-slate-500">
                              {option.description}
                            </span>
                          </div>
                        </div>
                        <span
                          className={cn(
                            'flex h-5 w-5 shrink-0 items-center justify-center rounded-full border transition-colors',
                            selected
                              ? 'border-[var(--brand)] bg-[var(--brand)] text-white'
                              : 'border-slate-300 bg-white',
                          )}
                        >
                          {selected && <Check className="h-3 w-3" strokeWidth={3} />}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Multi-select Services (work_scope) */}
              <div className="border-t border-slate-200/80 pt-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <FieldLabel required hint="(select all that apply)">
                    Services
                  </FieldLabel>
                  {workScope.length === 0 && (
                    <span className="text-xs font-medium text-amber-700">
                      Select at least one service
                    </span>
                  )}
                </div>
                <div className="mt-2.5 grid grid-cols-1 gap-2.5 sm:grid-cols-2 xl:grid-cols-3">
                  {WORK_SERVICE_VALUES.map(service => {
                    const active = workScope.includes(service);
                    return (
                      <button
                        key={service}
                        type="button"
                        onClick={() => toggleService(service)}
                        aria-pressed={active}
                        className={cn(
                          'flex w-full cursor-pointer items-center gap-2.5 rounded-xl border px-3.5 py-2.5 text-left text-sm font-medium transition-all',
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
            </div>
          </FormSectionCard>

          {/* 1b. Graphic Design Details (placed right under Project Category & Services so users specify design types immediately) */}
          {isGraphicDesignActive && (
            <FormSectionCard
              icon={<Palette className="h-5 w-5" />}
              title="Graphic Design"
              description="Choose the design types and add any brief details for the graphic designer."
              accent="violet"
              badge={category === 'Graphic Design' ? 'Deliverables' : 'Optional details'}
            >
              {selectedDesignTypes.map(t => (
                <input key={t} type="hidden" name="design_types" value={t} />
              ))}

              <div className="space-y-5">
                {/* Admin-editable Graphic Design subcategories */}
                <div>
                  <FieldLabel hint="(select all that apply)">Design Type</FieldLabel>
                  <div className="mt-2.5 grid grid-cols-1 gap-2.5 sm:grid-cols-2 xl:grid-cols-3">
                    {designTypes.map(typeName => {
                      const active = selectedDesignTypes.includes(typeName);
                      return (
                        <button
                          key={typeName}
                          type="button"
                          onClick={() => toggleDesignType(typeName)}
                          aria-pressed={active}
                          className={cn(
                            'flex w-full cursor-pointer items-center gap-2.5 rounded-xl border px-3.5 py-2.5 text-left text-sm font-medium transition-all',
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
                          <span className="truncate">{typeName}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Platform / Placement (cols 1–2) + Designs / Variants stepper (col 3) — aligned to the 3-column grid above */}
                <div className="grid grid-cols-1 gap-4 border-t border-slate-200/80 pt-5 sm:grid-cols-3">
                  <div className="sm:col-span-2">
                    <FieldLabel htmlFor="design_target_channel" hint="(optional)">
                      Platform / Placement
                    </FieldLabel>
                    <input
                      type="text"
                      name="design_target_channel"
                      id="design_target_channel"
                      value={designTargetChannel}
                      onChange={e => setDesignTargetChannel(e.target.value)}
                      placeholder="e.g. Instagram, Email Newsletter, Campus TV"
                      className={cn(FIELD_INPUT_CLASS, 'mt-2')}
                    />
                  </div>

                  <div>
                    <FieldLabel htmlFor="design_deliverable_count" hint="(optional)">
                      Designs / Variants
                    </FieldLabel>
                    <div className="mt-2 flex h-11 w-full items-center overflow-hidden rounded-lg border border-slate-300 bg-slate-50/60 shadow-2xs transition-colors focus-within:border-[var(--brand)] focus-within:bg-white focus-within:ring-2 focus-within:ring-[var(--brand-ring)]">
                      <button
                        type="button"
                        onClick={() =>
                          setDesignDeliverableCount(prev =>
                            String(Math.max(1, (parseInt(prev, 10) || 1) - 1)),
                          )
                        }
                        disabled={(parseInt(designDeliverableCount, 10) || 1) <= 1}
                        aria-label="Decrease design count"
                        className="flex h-full w-11 shrink-0 cursor-pointer items-center justify-center text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 disabled:cursor-not-allowed disabled:opacity-40"
                      >
                        <Minus className="h-4 w-4" />
                      </button>
                      <input
                        type="text"
                        inputMode="numeric"
                        pattern="[0-9]*"
                        name="design_deliverable_count"
                        id="design_deliverable_count"
                        value={designDeliverableCount}
                        onChange={e => {
                          const v = e.target.value.replace(/[^0-9]/g, '');
                          setDesignDeliverableCount(v);
                        }}
                        placeholder="1"
                        className="h-full min-w-0 flex-1 border-x border-slate-300 bg-white text-center text-[15px] font-semibold tabular-nums text-slate-900 focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          setDesignDeliverableCount(prev =>
                            String(Math.min(100, (parseInt(prev, 10) || 0) + 1)),
                          )
                        }
                        aria-label="Increase design count"
                        className="flex h-full w-11 shrink-0 cursor-pointer items-center justify-center text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900"
                      >
                        <Plus className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                </div>

                {/* Design Brief / Copy */}
                <div>
                  <FieldLabel htmlFor="design_copy_notes" hint="(optional)">
                    Key Text / Design Brief
                  </FieldLabel>
                  <textarea
                    name="design_copy_notes"
                    id="design_copy_notes"
                    rows={3}
                    value={designCopyNotes}
                    onChange={e => setDesignCopyNotes(e.target.value)}
                    placeholder="Headline, date/venue copy, QR link, logos to include, or visual direction…"
                    className={cn(FIELD_INPUT_CLASS, 'mt-2 resize-y')}
                  />
                </div>

                {!showVideosCard && (
                  <div className="flex items-center justify-between border-t border-slate-200/80 pt-4 text-xs text-slate-500">
                    <span>No video files needed for this Graphic Design request.</span>
                    <button
                      type="button"
                      onClick={() => {
                        setShowVideosForDesign(true);
                        setVideoCount(1);
                      }}
                      className="inline-flex cursor-pointer items-center gap-1 font-semibold text-[color:var(--brand-ink)] hover:underline"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      Also add videos
                    </button>
                  </div>
                )}
              </div>
            </FormSectionCard>
          )}

          {/* 2. Details & Schedule */}
          <FormSectionCard
            icon={<Clapperboard className="h-5 w-5" />}
            title="Details & Schedule"
            description="Set the title, deadline, and academic term for reporting."
            accent="brand"
          >
            <div className="space-y-5">
              <div>
                <FieldLabel htmlFor="course_name" required>
                  {categoryCfg.titleLabel}
                </FieldLabel>
                <input
                  type="text"
                  name="course_name"
                  id="course_name"
                  required
                  placeholder={categoryCfg.titlePlaceholder}
                  className={cn(FIELD_INPUT_CLASS, 'mt-2 text-base font-medium')}
                  value={courseName}
                  onChange={e => setCourseName(e.target.value)}
                />
              </div>

              <div
                className={cn(
                  'grid grid-cols-1 gap-5',
                  categoryCfg.showEventDate ? 'sm:grid-cols-3' : 'sm:grid-cols-2',
                )}
              >
                {categoryCfg.showEventDate && (
                  <div>
                    <FieldLabel htmlFor="taping_date" hint="(optional)">
                      {categoryCfg.eventDateLabel}
                    </FieldLabel>
                    <input
                      type="date"
                      name="taping_date"
                      id="taping_date"
                      value={eventDate}
                      onChange={e => setEventDate(e.target.value)}
                      className={cn(FIELD_INPUT_CLASS, 'mt-2')}
                    />
                  </div>
                )}

                <div>
                  <FieldLabel htmlFor="due_date" required>
                    Due Date
                  </FieldLabel>
                  <input
                    type="date"
                    name="due_date"
                    id="due_date"
                    required
                    value={dueDate}
                    onChange={e => setDueDate(e.target.value)}
                    className={cn(FIELD_INPUT_CLASS, 'mt-2')}
                  />
                </div>

                <div>
                  <FieldLabel htmlFor="term_id" required>
                    Academic Term
                  </FieldLabel>
                  <input type="hidden" name="term_id" value={selectedTermId} />
                  <div className="mt-2">
                    <Select value={selectedTermId || undefined} onValueChange={setSelectedTermId}>
                      <SelectTrigger
                        id="term_id"
                        className="h-11 w-full text-[15px] font-medium"
                      >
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
                                {group.items.map(term => (
                                  <SelectItem key={term.id} value={String(term.id)}>
                                    {term.name}
                                  </SelectItem>
                                ))}
                              </SelectGroup>
                            ))
                          : terms.map(term => (
                              <SelectItem key={term.id} value={String(term.id)}>
                                {term.name}
                              </SelectItem>
                            ))}
                      </SelectContent>
                    </Select>
                  </div>
                </div>
              </div>
            </div>
          </FormSectionCard>

          {/* 3. Academic Unit / Requested By / Social Media Collaboration */}
          <FormSectionCard
            icon={<GraduationCap className="h-5 w-5" />}
            title={
              categoryCfg.requireAcademicUnit
                ? 'Academic Unit & Lecturer'
                : category === 'Social Media'
                  ? 'For / Collaboration'
                  : 'Requested By'
            }
            description={
              categoryCfg.requireAcademicUnit
                ? 'Pick the faculty first to filter matching study programs and lecturers.'
                : category === 'Social Media'
                  ? 'Internal CTL social media by default, or pick a collaborating faculty or UPH unit.'
                  : 'Choose whether this request comes from a university unit or an academic faculty.'
            }
            accent="indigo"
            badge={!categoryCfg.requireAcademicUnit ? 'Optional' : undefined}
          >
            <div className="space-y-5">
              {/* Clear segmented toggle for non-course categories */}
              {!categoryCfg.requireAcademicUnit &&
                (category === 'Social Media' ? (
                  <div className="grid grid-cols-1 gap-1.5 rounded-xl border border-slate-200 bg-slate-100/80 p-1 sm:grid-cols-3">
                    <button
                      type="button"
                      onClick={() => switchRequesterMode('ctl')}
                      aria-pressed={requesterMode === 'ctl'}
                      className={cn(
                        'cursor-pointer rounded-lg px-3 py-2 text-sm font-semibold transition-all',
                        requesterMode === 'ctl'
                          ? 'bg-white text-[color:var(--brand-ink)] shadow-xs ring-1 ring-slate-200'
                          : 'text-slate-600 hover:text-slate-900',
                      )}
                    >
                      CTL (Internal)
                    </button>
                    <button
                      type="button"
                      onClick={() => switchRequesterMode('faculty')}
                      aria-pressed={requesterMode === 'faculty'}
                      className={cn(
                        'cursor-pointer rounded-lg px-3 py-2 text-sm font-semibold transition-all',
                        requesterMode === 'faculty'
                          ? 'bg-white text-[color:var(--brand-ink)] shadow-xs ring-1 ring-slate-200'
                          : 'text-slate-600 hover:text-slate-900',
                      )}
                    >
                      Collab: Faculty
                    </button>
                    <button
                      type="button"
                      onClick={() => switchRequesterMode('unit')}
                      aria-pressed={requesterMode === 'unit'}
                      className={cn(
                        'cursor-pointer rounded-lg px-3 py-2 text-sm font-semibold transition-all',
                        requesterMode === 'unit'
                          ? 'bg-white text-[color:var(--brand-ink)] shadow-xs ring-1 ring-slate-200'
                          : 'text-slate-600 hover:text-slate-900',
                      )}
                    >
                      Collab: UPH Unit
                    </button>
                  </div>
                ) : (
                  <div className="grid grid-cols-2 gap-2 rounded-xl border border-slate-200 bg-slate-100/80 p-1">
                    <button
                      type="button"
                      onClick={() => switchRequesterMode('unit')}
                      aria-pressed={requesterMode === 'unit'}
                      className={cn(
                        'cursor-pointer rounded-lg px-3.5 py-2 text-sm font-semibold transition-all',
                        requesterMode === 'unit'
                          ? 'bg-white text-[color:var(--brand-ink)] shadow-xs ring-1 ring-slate-200'
                          : 'text-slate-600 hover:text-slate-900',
                      )}
                    >
                      University Unit / Other
                    </button>
                    <button
                      type="button"
                      onClick={() => switchRequesterMode('faculty')}
                      aria-pressed={requesterMode === 'faculty'}
                      className={cn(
                        'cursor-pointer rounded-lg px-3.5 py-2 text-sm font-semibold transition-all',
                        requesterMode === 'faculty'
                          ? 'bg-white text-[color:var(--brand-ink)] shadow-xs ring-1 ring-slate-200'
                          : 'text-slate-600 hover:text-slate-900',
                      )}
                    >
                      Academic Faculty
                    </button>
                  </div>
                ))}

              {/* Internal CTL mode for Social Media (zero typing needed, optional contact person) */}
              {category === 'Social Media' && requesterMode === 'ctl' && (
                <div className="space-y-4">
                  <input
                    type="hidden"
                    name="requester_name"
                    value={selectedUnitObj?.name ?? 'Center for Teaching & Learning (CTL)'}
                  />
                  <p className="rounded-xl border border-slate-200/80 bg-slate-50/70 px-4 py-3 text-sm text-slate-600">
                    For <span className="font-semibold text-slate-900">Center for Teaching &amp; Learning (CTL)</span>&apos;s own social media channels.
                  </p>

                  <div>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <FieldLabel htmlFor="ctl_contact_person" hint="(optional — who requested this)">
                        Requested By / Contact Person
                      </FieldLabel>
                      <button
                        type="button"
                        onClick={() => {
                          setModalInitialName('');
                          setModalEntityMode('contact');
                          setIsModalOpen(true);
                        }}
                        className={BRAND_GHOST_BUTTON_CLASS}
                      >
                        <PlusCircle className="h-4 w-4" />
                        New Contact
                      </button>
                    </div>
                    <LecturerCombobox
                      id="ctl_contact_person"
                      name="lecturer_id"
                      entityLabel="person"
                      lecturers={lecturerDirectory}
                      selectedUnitId={selectedUnitObj?.id ?? null}
                      selectedUnitName={selectedUnitObj?.name ?? 'CTL'}
                      value={selectedLecturerId}
                      onChange={setSelectedLecturerId}
                      onLinkAndSelect={handleLinkAndSelectUnitContact}
                      onCreateNew={initial => {
                        setModalInitialName(initial);
                        setModalEntityMode('contact');
                        setIsModalOpen(true);
                      }}
                      className="mt-2"
                    />
                  </div>
                </div>
              )}

              {/* Unit / Non-Faculty mode — admin-managed University Units dropdown + Contact Person picker */}
              {!categoryCfg.requireAcademicUnit &&
                requesterMode === 'unit' &&
                (() => {
                  const isCustomUnitMode =
                    useCustomUnit ||
                    (Boolean(requesterName) && !universityUnits.includes(requesterName));
                  return (
                    <div className="space-y-4">
                      <div>
                        <FieldLabel htmlFor="university_unit_select" required>
                          {categoryCfg.requesterLabel}
                        </FieldLabel>
                        <SearchableSelect
                          id="university_unit_select"
                          name={isCustomUnitMode ? undefined : 'requester_name'}
                          required={!isCustomUnitMode}
                          value={isCustomUnitMode ? '' : requesterName}
                          onChange={val => {
                            setUseCustomUnit(false);
                            setRequesterName(val);
                          }}
                          options={universityUnits.map(unit => ({
                            value: unit,
                            label: unit,
                          }))}
                          placeholder={
                            isCustomUnitMode
                              ? 'Custom unit / organization (see below)'
                              : 'Select university unit…'
                          }
                          searchPlaceholder="Search university units…"
                          clearable
                          footerAction={{
                            label: 'Other (type manually)…',
                            icon: <Pencil className="h-3.5 w-3.5 text-[color:var(--brand)]" />,
                            onClick: () => {
                              setUseCustomUnit(true);
                              if (universityUnits.includes(requesterName)) {
                                setRequesterName('');
                              }
                            },
                          }}
                          className="mt-2"
                        />
                      </div>

                      {isCustomUnitMode && (
                        <div>
                          <FieldLabel htmlFor="requester_name">Custom Unit / Organization</FieldLabel>
                          <input
                            type="text"
                            name="requester_name"
                            id="requester_name"
                            value={requesterName}
                            onChange={e => setRequesterName(e.target.value)}
                            placeholder={categoryCfg.requesterPlaceholder}
                            className={cn(FIELD_INPUT_CLASS, 'mt-1.5')}
                            autoFocus
                          />
                        </div>
                      )}

                      {/* Optional Contact Person / Requester from this unit */}
                      <div>
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <FieldLabel htmlFor="unit_contact_person" hint="(optional — who requested this)">
                            Requested By / Contact Person
                          </FieldLabel>
                          <button
                            type="button"
                            onClick={() => {
                              setModalInitialName('');
                              setModalEntityMode('contact');
                              setIsModalOpen(true);
                            }}
                            className={BRAND_GHOST_BUTTON_CLASS}
                          >
                            <PlusCircle className="h-4 w-4" />
                            New Contact
                          </button>
                        </div>
                        <LecturerCombobox
                          id="unit_contact_person"
                          name="lecturer_id"
                          entityLabel="person"
                          lecturers={lecturerDirectory}
                          selectedUnitId={selectedUnitObj?.id ?? null}
                          selectedUnitName={selectedUnitObj?.name}
                          value={selectedLecturerId}
                          onChange={setSelectedLecturerId}
                          onLinkAndSelect={handleLinkAndSelectUnitContact}
                          onCreateNew={initial => {
                            setModalInitialName(initial);
                            setModalEntityMode('contact');
                            setIsModalOpen(true);
                          }}
                          className="mt-2"
                        />
                      </div>
                    </div>
                  );
                })()}

              {/* Academic Faculty cascade (always shown for Course Video, or when Academic Faculty tab is chosen) */}
              {(categoryCfg.requireAcademicUnit || requesterMode === 'faculty') && (
                <>
                  {/* Step 1: Faculty */}
                  <div className="flex gap-4">
                    <div className="flex flex-col items-center">
                      <StepCircle
                        step={1}
                        done={Boolean(selectedFaculty)}
                        active={!selectedFaculty}
                      />
                      {(categoryCfg.requireAcademicUnit || selectedFaculty) && (
                        <div className="mt-2 w-0.5 flex-1 bg-slate-200" />
                      )}
                    </div>
                    <div className="flex-1 pb-2">
                      <FieldLabel
                        htmlFor="faculty_id"
                        required
                      >
                        Faculty
                      </FieldLabel>
                      <SearchableSelect
                        id="faculty_id"
                        name="faculty_id"
                        required
                        clearable={!categoryCfg.requireAcademicUnit}
                        value={selectedFaculty}
                        onChange={setSelectedFaculty}
                        options={faculties.map(faculty => ({
                          value: String(faculty.id),
                          label: faculty.name,
                        }))}
                        placeholder="Select faculty…"
                        searchPlaceholder="Search faculties…"
                        className="mt-2"
                      />
                    </div>
                  </div>

                  {/* Step 2: Study Program */}
                  {(categoryCfg.requireAcademicUnit || selectedFaculty) && (
                    <div className="flex gap-4">
                      <div className="flex flex-col items-center">
                        <StepCircle
                          step={2}
                          done={Boolean(selectedProdi)}
                          active={Boolean(selectedFaculty && !selectedProdi)}
                        />
                        <div className="mt-2 w-0.5 flex-1 bg-slate-200" />
                      </div>
                      <div className="flex-1 pb-2">
                        <FieldLabel
                          htmlFor="prodi_id"
                          required={categoryCfg.requireAcademicUnit}
                          hint={
                            selectedFaculty
                              ? `${filteredProdi.length} ${filteredProdi.length === 1 ? 'program' : 'programs'}`
                              : undefined
                          }
                        >
                          Study Program (Prodi)
                        </FieldLabel>
                        <SearchableSelect
                          id="prodi_id"
                          name="prodi_id"
                          required={categoryCfg.requireAcademicUnit}
                          clearable={!categoryCfg.requireAcademicUnit}
                          disabled={!selectedFaculty}
                          value={selectedProdi}
                          onChange={setSelectedProdi}
                          options={filteredProdi.map(p => ({
                            value: String(p.id),
                            label: p.name,
                          }))}
                          placeholder={
                            !selectedFaculty
                              ? 'Select a faculty first'
                              : categoryCfg.requireAcademicUnit
                                ? 'Select study program…'
                                : 'Optional — select study program…'
                          }
                          searchPlaceholder="Search study programs…"
                          className="mt-2"
                        />
                      </div>
                    </div>
                  )}

                  {/* Step 3: Lecturer */}
                  {(categoryCfg.requireAcademicUnit || selectedFaculty) && (
                    <div className="flex gap-4">
                      <div className="flex flex-col items-center">
                        <StepCircle
                          step={3}
                          done={Boolean(selectedLecturerId)}
                          active={Boolean(selectedFaculty && selectedProdi && !selectedLecturerId)}
                        />
                      </div>
                      <div className="flex-1">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <FieldLabel
                            htmlFor="lecturer_id"
                            required={categoryCfg.requireAcademicUnit}
                            hint={!categoryCfg.requireAcademicUnit ? '(optional)' : undefined}
                          >
                            Lecturer
                          </FieldLabel>
                          <button
                            type="button"
                            onClick={() => {
                              setModalInitialName('');
                              setModalEntityMode('lecturer');
                              setIsModalOpen(true);
                            }}
                            className={BRAND_GHOST_BUTTON_CLASS}
                          >
                            <PlusCircle className="h-4 w-4" />
                            New Lecturer
                          </button>
                        </div>
                        <LecturerCombobox
                          id="lecturer_id"
                          name="lecturer_id"
                          lecturers={lecturerDirectory}
                          selectedFacultyId={selectedFaculty ? parseInt(selectedFaculty, 10) : null}
                          selectedFacultyName={selectedFacultyObj?.name}
                          value={selectedLecturerId}
                          onChange={setSelectedLecturerId}
                          onLinkAndSelect={handleLinkAndSelectLecturer}
                          onCreateNew={initial => {
                            setModalInitialName(initial);
                            setModalEntityMode('lecturer');
                            setIsModalOpen(true);
                          }}
                          required={categoryCfg.requireAcademicUnit}
                          disabled={!selectedFaculty}
                          className="mt-2"
                        />
                      </div>
                    </div>
                  )}

                  {/* Optional extra contact/speaker name when Faculty is chosen on a non-course project */}
                  {!categoryCfg.requireAcademicUnit && selectedFaculty && (
                    <div className="border-t border-slate-200/80 pt-4">
                      <FieldLabel htmlFor="requester_name" hint="(optional — if not a lecturer above)">
                        Contact / Speaker Name
                      </FieldLabel>
                      <input
                        type="text"
                        name="requester_name"
                        id="requester_name"
                        value={requesterName}
                        onChange={e => setRequesterName(e.target.value)}
                        placeholder="e.g. Event PIC or guest speaker name"
                        className={cn(FIELD_INPUT_CLASS, 'mt-2')}
                      />
                    </div>
                  )}
                </>
              )}
            </div>
          </FormSectionCard>

          {/* Keep video_count submitted as 0 when Videos card is replaced by Graphic Design */}
          {!showVideosCard && <input type="hidden" name="video_count" value={0} />}

          {/* 4b. Videos */}
          {showVideosCard && (
            <FormSectionCard
              icon={<Film className="h-5 w-5" />}
              title="Videos"
              description={
                videosRelevant
                  ? 'List the videos in this project. You can add, rename, or reorder them later.'
                  : 'Optional for this category — add videos only if this project produces edited video files.'
              }
              accent="emerald"
              badge={!categoryCfg.videosRequired ? 'Optional' : undefined}
              action={
                <div className="flex items-center gap-2">
                  <span className="text-sm font-medium text-slate-600">Count</span>
                  <div className="inline-flex items-center overflow-hidden rounded-lg border border-slate-300 bg-white shadow-2xs">
                    <button
                      type="button"
                      onClick={() => stepVideoCount(-1)}
                      disabled={(typeof videoCount === 'number' ? videoCount : 0) <= 0}
                      aria-label="Decrease video count"
                      className="flex h-9 w-9 items-center justify-center text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 disabled:opacity-40"
                    >
                      <Minus className="h-4 w-4" />
                    </button>
                    <input
                      type="text"
                      inputMode="numeric"
                      pattern="[0-9]*"
                      name="video_count"
                      id="video_count"
                      aria-label="Number of videos"
                      value={videoCount}
                      onChange={handleVideoCountChange}
                      className="h-9 w-14 border-x border-slate-300 bg-white text-center text-[15px] font-semibold tabular-nums text-slate-900 focus:bg-[var(--brand-soft)] focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => stepVideoCount(1)}
                      aria-label="Increase video count"
                      className="flex h-9 w-9 items-center justify-center text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900"
                    >
                      <Plus className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              }
            >
              {videoTitles.length === 0 ? (
                <div className="rounded-xl border-2 border-dashed border-slate-300/80 bg-slate-50/70 px-5 py-6 text-center">
                  <p className="text-sm text-slate-600">
                    {categoryCfg.videosRequired
                      ? 'Add at least one video for this project.'
                      : `No video files needed for ${category} unless you are also producing edited videos.`}
                  </p>
                  <button
                    type="button"
                    onClick={() => setVideoCount(1)}
                    className={cn(BRAND_GHOST_BUTTON_CLASS, 'mt-3')}
                  >
                    <Plus className="h-4 w-4" />
                    Add a video
                  </button>
                </div>
              ) : (
                <div className="space-y-3">
                  {videoTitles.map((title, index) => (
                    <div key={index} className="group flex items-center gap-3">
                      <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-slate-100 text-sm font-semibold tabular-nums text-slate-600 group-focus-within:border-[var(--brand-border)] group-focus-within:bg-[var(--brand-soft)] group-focus-within:text-[color:var(--brand-ink)]">
                        {String(index + 1).padStart(2, '0')}
                      </span>
                      <input
                        type="text"
                        name={`video_title_${index}`}
                        id={`video_title_${index}`}
                        aria-label={`Video ${index + 1} title`}
                        value={title}
                        onChange={e => handleTitleChange(index, e.target.value)}
                        placeholder={defaultVideoTitle(courseName, index)}
                        className={FIELD_INPUT_CLASS}
                        required
                      />
                      {(videoTitles.length > 1 || !categoryCfg.videosRequired) && (
                        <button
                          type="button"
                          onClick={() => removeVideoAt(index)}
                          aria-label={`Remove video ${index + 1}`}
                          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-red-50 hover:text-red-600"
                        >
                          <Trash2 className="h-4.5 w-4.5" />
                        </button>
                      )}
                    </div>
                  ))}

                  <button
                    type="button"
                    onClick={() => stepVideoCount(1)}
                    className="mt-2 inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-sm font-semibold text-[color:var(--brand-ink)] transition-colors hover:bg-[var(--brand-soft)]"
                  >
                    <Plus className="h-4 w-4" />
                    Add another video
                  </button>
                </div>
              )}
            </FormSectionCard>
          )}

          {/* 5. Team Members (Optional, category-aware role suggestions) */}
          <FormSectionCard
            icon={<Users className="h-5 w-5" />}
            title="Team Members"
            description="Assign roles now, or leave blank and assign later from the project page."
            accent="violet"
            badge="Optional"
            action={
              <button
                type="button"
                onClick={addAssignment}
                className={BRAND_GHOST_BUTTON_CLASS}
              >
                <UserPlus className="h-4 w-4" />
                Add Member
              </button>
            }
          >
            {/* Hidden serialised assignment data consumed by createProject() */}
            <input type="hidden" name="assignment_count" value={assignments.length} />
            {assignments.map((a, i) => (
              <input
                key={`hid-pid-${i}`}
                type="hidden"
                name={`assignment_${i}_profile_id`}
                value={a.profileId}
              />
            ))}
            {assignments.map((a, i) => (
              <input
                key={`hid-role-${i}`}
                type="hidden"
                name={`assignment_${i}_role`}
                value={a.role}
              />
            ))}

            {assignments.length === 0 ? (
              <button
                type="button"
                onClick={addAssignment}
                className="flex w-full cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed border-slate-300/80 bg-slate-50/70 px-5 py-7 text-center transition-colors hover:border-[var(--brand-border)] hover:bg-[var(--brand-soft)]"
              >
                <span className="flex h-10 w-10 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-500 shadow-2xs">
                  <UserPlus className="h-5 w-5" />
                </span>
                <span className="mt-2.5 text-[15px] font-semibold text-slate-800">
                  No team members added yet
                </span>
                <span className="mt-0.5 text-sm text-slate-500">
                  Recommended for {category}: {roleGroups.recommended.slice(0, 3).join(', ')}
                </span>
              </button>
            ) : (
              <div className="space-y-3">
                {assignments.map((a, i) => {
                  const chosenProfile = profiles.find(p => p.id === a.profileId);
                  const dotColor =
                    chosenProfile?.role === 'Digital Content Specialist'
                      ? 'bg-blue-500'
                      : chosenProfile?.role === 'Instructional Designer'
                        ? 'bg-purple-500'
                        : chosenProfile?.role === 'Admin'
                          ? 'bg-amber-500'
                          : 'bg-slate-300';

                  return (
                    <div
                      key={i}
                      className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-slate-50/80 p-3.5 sm:flex-row sm:items-center"
                    >
                      <div className="flex flex-1 items-center gap-3">
                        <span
                          className={cn('h-2.5 w-2.5 shrink-0 rounded-full', dotColor)}
                          aria-hidden
                        />
                        <Select
                          value={a.profileId || undefined}
                          onValueChange={v => updateAssignment(i, 'profileId', v)}
                        >
                          <SelectTrigger className="h-11 flex-1 rounded-lg border-slate-300 bg-white text-[15px] shadow-2xs">
                            <SelectValue placeholder="Select team member…" />
                          </SelectTrigger>
                          <SelectContent>
                            {profilesByRole.dcs.length > 0 && (
                              <SelectGroup>
                                <SelectLabel className="border-b border-blue-100 bg-blue-50/50 font-bold text-blue-800">
                                  Digital Content Specialists
                                </SelectLabel>
                                {profilesByRole.dcs.map(p => (
                                  <SelectItem
                                    key={p.id}
                                    value={p.id}
                                    className="cursor-pointer py-2 pl-6 text-sm transition-colors focus:bg-blue-50 focus:text-blue-900 data-[highlighted]:bg-blue-50"
                                  >
                                    {p.full_name}
                                  </SelectItem>
                                ))}
                              </SelectGroup>
                            )}
                            {profilesByRole.id.length > 0 && (
                              <SelectGroup>
                                <SelectLabel className="mt-2 border-b border-purple-100 bg-purple-50/50 font-bold text-purple-800">
                                  Instructional Designers
                                </SelectLabel>
                                {profilesByRole.id.map(p => (
                                  <SelectItem
                                    key={p.id}
                                    value={p.id}
                                    className="cursor-pointer py-2 pl-6 text-sm transition-colors focus:bg-purple-50 focus:text-purple-900 data-[highlighted]:bg-purple-50"
                                  >
                                    {p.full_name}
                                  </SelectItem>
                                ))}
                              </SelectGroup>
                            )}
                            {profilesByRole.admin.length > 0 && (
                              <SelectGroup>
                                <SelectLabel className="mt-2 border-b border-yellow-100 bg-yellow-50/50 font-bold text-yellow-800">
                                  Admins
                                </SelectLabel>
                                {profilesByRole.admin.map(p => (
                                  <SelectItem
                                    key={p.id}
                                    value={p.id}
                                    className="cursor-pointer py-2 pl-6 text-sm transition-colors focus:bg-yellow-50 focus:text-yellow-900 data-[highlighted]:bg-yellow-50"
                                  >
                                    {p.full_name}
                                  </SelectItem>
                                ))}
                              </SelectGroup>
                            )}
                          </SelectContent>
                        </Select>
                      </div>

                      <div className="flex flex-1 items-center gap-2.5">
                        {/* Smart role dropdown — recommended roles for this category first */}
                        <Select
                          value={a.role || undefined}
                          onValueChange={v => updateAssignment(i, 'role', v)}
                        >
                          <SelectTrigger className="h-11 flex-1 rounded-lg border-slate-300 bg-white text-[15px] shadow-2xs">
                            <SelectValue placeholder="Select project role…" />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectGroup>
                              <SelectLabel className="border-b border-blue-100 bg-blue-50/60 py-1 font-bold text-blue-800">
                                {workScope.length > 0
                                  ? 'Recommended for selected services'
                                  : `Recommended for ${categoryCfg.shortLabel}`}
                              </SelectLabel>
                              {roleGroups.recommended.map(role => (
                                <SelectItem
                                  key={role}
                                  value={role}
                                  className="cursor-pointer py-1.5 pl-8 text-sm transition-colors focus:bg-blue-50 focus:text-blue-900 data-[highlighted]:bg-blue-50"
                                >
                                  {role}
                                </SelectItem>
                              ))}
                            </SelectGroup>
                            {roleGroups.other.length > 0 && (
                              <SelectGroup>
                                <SelectLabel className="mt-1 border-b border-slate-200 bg-slate-50 py-1 font-bold text-slate-600">
                                  Other Roles
                                </SelectLabel>
                                {roleGroups.other.map(role => (
                                  <SelectItem
                                    key={role}
                                    value={role}
                                    className="cursor-pointer py-1.5 pl-8 text-sm transition-colors focus:bg-slate-100 data-[highlighted]:bg-slate-100"
                                  >
                                    {role}
                                  </SelectItem>
                                ))}
                              </SelectGroup>
                            )}
                          </SelectContent>
                        </Select>

                        {a.autoRole && (
                          <span
                            title="Auto-suggested because this staff member is the sole default specialist for a selected service. Edit or remove anytime."
                            className="hidden shrink-0 rounded-full border border-[var(--brand-border)] bg-[var(--brand-soft)] px-2 py-0.5 text-[11px] font-semibold text-[color:var(--brand-ink)] sm:inline-flex"
                          >
                            Auto
                          </span>
                        )}

                        <button
                          type="button"
                          onClick={() => removeAssignment(i)}
                          aria-label="Remove team member"
                          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border border-transparent text-slate-400 transition-colors hover:border-red-200 hover:bg-red-50 hover:text-red-600"
                        >
                          <Trash2 className="h-4.5 w-4.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}

                {firstMainEditor && videoTitles.length > 0 && (
                  <div className="flex items-start gap-2.5 rounded-xl border border-[var(--brand-border)] bg-[var(--brand-soft)] px-4 py-3 text-sm text-[color:var(--brand-ink)]">
                    <Info className="mt-0.5 h-4 w-4 shrink-0 text-[color:var(--brand)]" />
                    <p>
                      <span className="font-semibold">{firstMainEditor.full_name}</span> will be
                      set as the default main editor on all initial videos (and can be overridden
                      per video later).
                    </p>
                  </div>
                )}
              </div>
            )}
          </FormSectionCard>

          {/* 6. Resources & Notes */}
          <FormSectionCard
            icon={<FolderOpen className="h-5 w-5" />}
            title="Resources & Notes"
            description="Attach the shared working folder or any production notes for the team."
            accent="slate"
            badge="Optional"
          >
            <div className="space-y-5">
              <div>
                <FieldLabel htmlFor="project_folder_url">Project Folder Link</FieldLabel>
                <div className="relative mt-2">
                  <Link2
                    aria-hidden
                    className="pointer-events-none absolute left-3.5 top-1/2 h-4.5 w-4.5 -translate-y-1/2 text-slate-400"
                  />
                  <input
                    type="text"
                    name="project_folder_url"
                    id="project_folder_url"
                    placeholder="https://… (OneDrive, Google Drive, or Panopto folder)"
                    className={cn(FIELD_INPUT_CLASS, 'pl-11')}
                  />
                </div>
              </div>
              <div>
                <FieldLabel htmlFor="notes">Notes</FieldLabel>
                <textarea
                  name="notes"
                  id="notes"
                  rows={3}
                  placeholder="Subtitle requirements, taping preferences, special instructions…"
                  className={cn(FIELD_INPUT_CLASS, 'mt-2 resize-y')}
                />
              </div>
            </div>
          </FormSectionCard>
        </div>

        {/* RIGHT COLUMN — Sticky Live Summary & Submit Rail */}
        <aside className="space-y-4 lg:sticky lg:top-6 lg:col-span-4">
          <div className="overflow-hidden rounded-2xl border border-slate-300/80 bg-white shadow-md shadow-slate-900/[0.05]">
            <div className="border-b border-slate-200/80 bg-slate-50/80 px-6 py-4">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <span className="flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--brand-border)] bg-[var(--brand-soft)] text-[color:var(--brand)]">
                    <ClipboardList className="h-4 w-4" />
                  </span>
                  <h2 className="text-base font-semibold tracking-tight text-slate-900">
                    Request Summary
                  </h2>
                </div>
                <span
                  className={cn(
                    'inline-flex items-center gap-1 rounded-full px-3 py-0.5 text-xs font-semibold',
                    allReady
                      ? 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200'
                      : 'border border-slate-200 bg-white text-slate-600',
                  )}
                >
                  {allReady && <CheckCircle2 className="h-3.5 w-3.5" />}
                  {allReady ? 'Ready' : `${completedChecks}/${requiredChecks.length} filled`}
                </span>
              </div>
              <div
                className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-slate-200/80"
                role="progressbar"
                aria-valuenow={completedChecks}
                aria-valuemin={0}
                aria-valuemax={requiredChecks.length}
                aria-label="Required fields completed"
              >
                <div
                  className={cn(
                    'h-full rounded-full transition-all duration-300',
                    allReady ? 'bg-emerald-500' : 'bg-[var(--brand)]',
                  )}
                  style={{ width: `${(completedChecks / requiredChecks.length) * 100}%` }}
                />
              </div>
            </div>

            <div className="space-y-5 p-6">
              {/* Title, Category & Services */}
              <div>
                <p
                  className={cn(
                    'text-lg font-semibold leading-snug',
                    courseName.trim() ? 'text-slate-900' : 'italic text-slate-400',
                  )}
                >
                  {courseName.trim() || `Untitled ${categoryCfg.shortLabel.toLowerCase()}`}
                </p>
                <div className="mt-2.5 flex flex-wrap items-center gap-2">
                  <span
                    className={cn(
                      'inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs font-semibold',
                      categoryCfg.badgeClass,
                    )}
                  >
                    <CurrentCategoryIcon className="h-3.5 w-3.5" />
                    {categoryCfg.label}
                  </span>
                  {selectedTerm && (
                    <span className="rounded-md border border-slate-200 bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-700">
                      Term {selectedTerm.name}
                    </span>
                  )}
                </div>
                {workScope.length > 0 && (
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {workScope.map(service => (
                      <span
                        key={service}
                        className="rounded-full border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] font-medium text-slate-600"
                      >
                        {service}
                      </span>
                    ))}
                  </div>
                )}
              </div>

              <dl className="space-y-3 border-t border-slate-200/80 pt-4 text-sm">
                {categoryCfg.showEventDate && (
                  <div className="flex items-start justify-between gap-3">
                    <dt className="flex items-center gap-1.5 text-slate-500">
                      <Calendar className="h-4 w-4 text-slate-400" />
                      {categoryCfg.eventDateLabel}
                    </dt>
                    <dd className="text-right font-medium text-slate-900">
                      {eventDate ? (
                        formatDate(eventDate)
                      ) : (
                        <span className="font-normal text-slate-400">Not set</span>
                      )}
                    </dd>
                  </div>
                )}

                <div className="flex items-start justify-between gap-3">
                  <dt className="flex items-center gap-1.5 text-slate-500">
                    <Calendar className="h-4 w-4 text-slate-400" />
                    Due date
                  </dt>
                  <dd className="text-right font-medium text-slate-900">
                    {dueDate ? (
                      formatDate(dueDate)
                    ) : (
                      <span className="font-normal text-slate-400">Not set</span>
                    )}
                  </dd>
                </div>

                {category === 'Social Media' && requesterMode === 'ctl' ? (
                  <div className="flex items-start justify-between gap-3">
                    <dt className="text-slate-500">For</dt>
                    <dd className="max-w-[62%] truncate text-right font-medium text-slate-900">
                      CTL (Internal)
                    </dd>
                  </div>
                ) : (
                  categoryCfg.showRequesterField &&
                  requesterName.trim() && (
                    <div className="flex items-start justify-between gap-3">
                      <dt className="text-slate-500">{categoryCfg.requesterLabel}</dt>
                      <dd className="max-w-[62%] truncate text-right font-medium text-slate-900">
                        {requesterName.trim()}
                      </dd>
                    </div>
                  )
                )}

                {(categoryCfg.requireAcademicUnit || selectedFacultyObj) && (
                  <div className="flex items-start justify-between gap-3">
                    <dt className="text-slate-500">Faculty</dt>
                    <dd className="max-w-[62%] truncate text-right font-medium text-slate-900">
                      {selectedFacultyObj?.name ?? (
                        <span className="font-normal text-slate-400">Not set</span>
                      )}
                    </dd>
                  </div>
                )}

                {(categoryCfg.requireAcademicUnit || selectedProdiObj) && (
                  <div className="flex items-start justify-between gap-3">
                    <dt className="text-slate-500">Study Program</dt>
                    <dd className="max-w-[62%] truncate text-right font-medium text-slate-900">
                      {selectedProdiObj?.name ?? (
                        <span className="font-normal text-slate-400">Not set</span>
                      )}
                    </dd>
                  </div>
                )}

                {(categoryCfg.requireAcademicUnit || selectedLecturerObj) && (
                  <div className="flex items-start justify-between gap-3">
                    <dt className="text-slate-500">
                      {categoryCfg.requireAcademicUnit || requesterMode === 'faculty'
                        ? 'Lecturer'
                        : 'Contact'}
                    </dt>
                    <dd className="max-w-[62%] truncate text-right font-medium text-slate-900">
                      {selectedLecturerObj?.name ?? (
                        <span className="font-normal text-slate-400">Not set</span>
                      )}
                    </dd>
                  </div>
                )}
              </dl>

              {/* Graphic Design summary */}
              {isGraphicDesignActive && (
                <div className="border-t border-slate-200/80 pt-4">
                  <div className="flex items-center justify-between text-sm">
                    <span className="font-medium text-slate-600">Graphic Design</span>
                    <span className="font-semibold tabular-nums text-slate-800">
                      {designDeliverableCount
                        ? `${designDeliverableCount} ${Number(designDeliverableCount) === 1 ? 'design' : 'designs'}`
                        : 'Brief'}
                    </span>
                  </div>
                  {selectedDesignTypes.length > 0 ? (
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {selectedDesignTypes.map(typeName => (
                        <span
                          key={typeName}
                          className="rounded-md border border-violet-200 bg-violet-50 px-2 py-0.5 text-xs font-medium text-violet-800"
                        >
                          {typeName}
                        </span>
                      ))}
                    </div>
                  ) : (
                    <p className="mt-1.5 text-xs text-slate-400">No design type selected yet</p>
                  )}
                  {designTargetChannel.trim() && (
                    <p className="mt-1.5 text-xs text-slate-500">
                      Platform: {designTargetChannel.trim()}
                    </p>
                  )}
                </div>
              )}

              {/* Videos preview */}
              {showVideosCard && (
                <div className="border-t border-slate-200/80 pt-4">
                  <div className="flex items-center justify-between text-sm">
                    <span className="font-medium text-slate-600">Videos</span>
                    <span className="font-semibold tabular-nums text-slate-800">
                      {videoTitles.length} {videoTitles.length === 1 ? 'video' : 'videos'}
                    </span>
                  </div>
                  {videoTitles.length > 0 ? (
                    <ul className="mt-2.5 space-y-1.5 text-sm text-slate-700">
                      {videoTitles.slice(0, 3).map((title, idx) => (
                        <li key={idx} className="flex items-center gap-2 truncate">
                          <span className="font-mono text-xs text-slate-400">
                            {String(idx + 1).padStart(2, '0')}
                          </span>
                          <span className="truncate">
                            {title.trim() || defaultVideoTitle(courseName, idx)}
                          </span>
                        </li>
                      ))}
                      {videoTitles.length > 3 && (
                        <li className="pl-7 text-xs text-slate-500">
                          +{videoTitles.length - 3} more
                        </li>
                      )}
                    </ul>
                  ) : (
                    <p className="mt-1.5 text-xs text-slate-400">
                      Tracked at project level (no video files)
                    </p>
                  )}
                </div>
              )}

              {/* Team Members preview */}
              <div className="border-t border-slate-200/80 pt-4">
                <div className="flex items-center justify-between text-sm">
                  <span className="font-medium text-slate-600">Team Members</span>
                  <span className="tabular-nums text-slate-500">
                    {filledAssignments.length}{' '}
                    {filledAssignments.length === 1 ? 'member' : 'members'}
                  </span>
                </div>
                {filledAssignments.length === 0 ? (
                  <p className="mt-1.5 text-sm text-slate-400">Can be assigned later</p>
                ) : (
                  <ul className="mt-2.5 space-y-2">
                    {filledAssignments.map((item, idx) => {
                      const theme = roleTheme(item.profile?.role);
                      return (
                        <li key={idx} className="flex items-center gap-2.5 text-sm">
                          <span
                            className={cn(
                              'flex h-7 w-7 shrink-0 items-center justify-center rounded-full border text-xs font-semibold',
                              theme.headingClass,
                            )}
                          >
                            {item.profile ? getInitials(item.profile.full_name) : '?'}
                          </span>
                          <div className="min-w-0 flex-1">
                            <p className="truncate font-medium text-slate-900">
                              {item.profile?.full_name}
                            </p>
                            <p className="truncate text-xs text-slate-500">{item.role}</p>
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>
            </div>

            {/* Action footer */}
            <div className="space-y-3 border-t border-slate-200/80 bg-slate-50/90 p-6">
              {state?.message && !state.success && (
                <div className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{state.message}</span>
                </div>
              )}

              <SubmitButton
                className={cn(BRAND_BUTTON_CLASS, 'w-full')}
                pendingText="Creating project…"
              >
                Create Project
              </SubmitButton>

              <Link
                href="/"
                className="flex w-full items-center justify-center rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 transition-colors hover:bg-slate-100 hover:text-slate-900"
              >
                Cancel
              </Link>
            </div>
          </div>

          <p className="hidden px-1 text-sm leading-relaxed text-slate-500 lg:block">
            Everything here — category, services, dates, team roles, and videos — can be updated
            anytime from the project page.
          </p>
        </aside>
      </form>

      {isModalOpen && (
        <AddLecturerModal
          faculties={faculties}
          universityUnits={universityUnitOptions}
          defaultFacultyId={modalEntityMode === 'lecturer' ? selectedFaculty : undefined}
          defaultUnitId={
            modalEntityMode === 'contact' && selectedUnitObj
              ? String(selectedUnitObj.id)
              : undefined
          }
          entityMode={modalEntityMode}
          initialName={modalInitialName}
          onClose={() => {
            setIsModalOpen(false);
            setModalInitialName('');
          }}
          onLecturerAdded={added => {
            if (added) {
              upsertDirectoryLecturer(added);
              setSelectedLecturerId(String(added.id));
            }
          }}
        />
      )}
    </>
  );
}

function StepCircle({ step, done, active }: { step: number; done: boolean; active: boolean }) {
  return (
    <span
      className={cn(
        'flex h-7 w-7 shrink-0 items-center justify-center rounded-full border text-xs font-bold transition-colors',
        done
          ? 'border-[var(--brand)] bg-[var(--brand)] text-white shadow-2xs'
          : active
            ? 'border-[var(--brand)] bg-[var(--brand-soft)] text-[color:var(--brand-ink)]'
            : 'border-slate-300 bg-slate-100 text-slate-500',
      )}
    >
      {done ? <Check className="h-3.5 w-3.5" strokeWidth={3} /> : step}
    </span>
  );
}
