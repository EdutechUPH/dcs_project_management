// src/lib/project-categories.ts
//
// Single source of truth for Project Categories, Services (work_scope), and how each
// category shapes intake (`/projects/new`), project detail (`/projects/[id]`),
// dashboard, analytics, and reports.
//
// Curated in code deliberately (not an admin table): categories drive form fields,
// role recommendations, and KPI aggregation rules.

import type { ProjectRole } from './constants';

export const PROJECT_CATEGORY_VALUES = [
  'Course Video',
  'Video Chapel',
  'Podcast',
  'Workshop',
  'Event Documentation',
  'Graphic Design',
  'Social Media',
  'Other DCS Projects',
] as const;

export type ProjectCategory = (typeof PROJECT_CATEGORY_VALUES)[number];

export const WORK_SERVICE_VALUES = [
  'Taping',
  'Video Editing',
  'AI Video Editing',
  'Audio Editing',
  'Animation',
  'Translation',
  'Live Streaming',
  'Event Documentation',
  'Graphic Design',
  'Materials Preparation',
  'Presenting',
  'Copywriting',
] as const;

export type WorkService = (typeof WORK_SERVICE_VALUES)[number];

export type CategoryConfig = {
  value: ProjectCategory;
  label: string;
  shortLabel: string;
  description: string;
  /** Label for the main title input (stored in `projects.course_name`). */
  titleLabel: string;
  titlePlaceholder: string;
  /** Whether Faculty + Study Program + Lecturer are required vs. optional. */
  requireAcademicUnit: boolean;
  /** Whether to show the optional Requester / Unit / Host text field (`projects.requester_name`). */
  showRequesterField: boolean;
  requesterLabel: string;
  requesterPlaceholder: string;
  defaultRequester?: string;
  /** Whether to show an Event / Recording / Chapel Date (`projects.taping_date`). */
  showEventDate: boolean;
  eventDateLabel: string;
  /** Services auto-selected when switching to this category on `/projects/new`. */
  defaultServices: WorkService[];
  /** Video list defaults when creating a new project of this category. */
  defaultVideoCount: number;
  videosRequired: boolean;
  /** Whether the Lecturer Feedback section is shown by default on `/projects/[id]`. */
  showLecturerFeedbackByDefault: boolean;
  /** Roles surfaced first in team-member role pickers for this category. */
  recommendedRoles: ProjectRole[];
  /** Tailwind classes for compact category pills across Dashboard, Detail, and Reports. */
  badgeClass: string;
  /** Dot colour for category legends. */
  dotClass: string;
};

export const CATEGORY_CONFIGS: readonly CategoryConfig[] = [
  {
    value: 'Course Video',
    label: 'Course Video',
    shortLabel: 'Course',
    description: 'Academic course lessons, lectures, animations, or translations',
    titleLabel: 'Course Name',
    titlePlaceholder: 'e.g. Foundations of Generative AI',
    requireAcademicUnit: true,
    showRequesterField: false,
    requesterLabel: 'Requester / Unit',
    requesterPlaceholder: '',
    showEventDate: false,
    eventDateLabel: 'Taping Date',
    defaultServices: ['Taping', 'Video Editing', 'Audio Editing'],
    defaultVideoCount: 1,
    videosRequired: true,
    showLecturerFeedbackByDefault: true,
    recommendedRoles: [
      'Instructional Designer',
      'Main Editor / Videographer',
      'Assistant Editor',
      'Assistant Videographer',
      'Sound Engineer',
    ],
    badgeClass: 'border-blue-200 bg-blue-50 text-blue-800',
    dotClass: 'bg-blue-500',
  },
  {
    value: 'Video Chapel',
    label: 'Video Chapel',
    shortLabel: 'Chapel',
    description: 'Weekly 1–2 min UPH University Chapel recap video (music & text)',
    titleLabel: 'Chapel Video Title / Week',
    titlePlaceholder: 'e.g. University Chapel – Week 4',
    requireAcademicUnit: false,
    showRequesterField: true,
    requesterLabel: 'University Unit',
    requesterPlaceholder: 'e.g. Chapel Department',
    defaultRequester: 'Chapel Department',
    showEventDate: true,
    eventDateLabel: 'Chapel Date',
    defaultServices: ['Video Editing'],
    defaultVideoCount: 1,
    videosRequired: true,
    showLecturerFeedbackByDefault: false,
    recommendedRoles: [
      'Main Editor / Videographer',
      'Assistant Editor',
      'Sound Engineer',
    ],
    badgeClass: 'border-indigo-200 bg-indigo-50 text-indigo-800',
    dotClass: 'bg-indigo-500',
  },
  {
    value: 'Podcast',
    label: 'Podcast',
    shortLabel: 'Podcast',
    description: 'Studio recording, live streaming, and/or post-production editing',
    titleLabel: 'Podcast / Episode Title',
    titlePlaceholder: 'e.g. Faculty of Law Podcast – Ep. 3',
    requireAcademicUnit: false,
    showRequesterField: true,
    requesterLabel: 'Host / Unit',
    requesterPlaceholder: 'e.g. Faculty of Law / Host name',
    showEventDate: true,
    eventDateLabel: 'Recording / Stream Date',
    defaultServices: ['Taping', 'Video Editing', 'Graphic Design'],
    defaultVideoCount: 1,
    videosRequired: false,
    showLecturerFeedbackByDefault: false,
    recommendedRoles: [
      'Main Editor / Videographer',
      'Assistant Videographer',
      'Sound Engineer',
      'Graphic Designer',
      'Live Stream Operator',
      'Assistant Editor',
    ],
    badgeClass: 'border-purple-200 bg-purple-50 text-purple-800',
    dotClass: 'bg-purple-500',
  },
  {
    value: 'Workshop',
    label: 'Workshop',
    shortLabel: 'Workshop',
    description: 'Training sessions & seminars — materials prep, presenting, or coverage',
    titleLabel: 'Workshop Title',
    titlePlaceholder: 'e.g. AI Teaching Tools Workshop',
    requireAcademicUnit: false,
    showRequesterField: true,
    requesterLabel: 'Organizer / Speaker',
    requesterPlaceholder: 'e.g. CTL / Speaker name',
    showEventDate: true,
    eventDateLabel: 'Workshop Date',
    defaultServices: ['Materials Preparation', 'Presenting', 'Event Documentation'],
    defaultVideoCount: 0,
    videosRequired: false,
    showLecturerFeedbackByDefault: false,
    recommendedRoles: [
      'Presenter / Trainer',
      'Instructional Designer',
      'Documenter / Photographer',
      'Main Editor / Videographer',
      'Assistant Videographer',
      'Live Stream Operator',
      'Sound Engineer',
    ],
    badgeClass: 'border-sky-200 bg-sky-50 text-sky-800',
    dotClass: 'bg-sky-500',
  },
  {
    value: 'Event Documentation',
    label: 'Event Documentation',
    shortLabel: 'Event',
    description: 'Photo/video coverage of campus events, with optional highlight edit',
    titleLabel: 'Event Name',
    titlePlaceholder: 'e.g. UPH Festival Opening Ceremony',
    requireAcademicUnit: false,
    showRequesterField: true,
    requesterLabel: 'Event Organizer / Unit',
    requesterPlaceholder: 'e.g. Student Affairs / Marketing',
    showEventDate: true,
    eventDateLabel: 'Event Date',
    defaultServices: ['Event Documentation'],
    defaultVideoCount: 0,
    videosRequired: false,
    showLecturerFeedbackByDefault: false,
    recommendedRoles: [
      'Documenter / Photographer',
      'Main Editor / Videographer',
      'Assistant Videographer',
      'Live Stream Operator',
      'Assistant Editor',
    ],
    badgeClass: 'border-slate-300 bg-slate-100 text-slate-700',
    dotClass: 'bg-slate-500',
  },
  {
    value: 'Graphic Design',
    label: 'Graphic Design',
    shortLabel: 'Design',
    description: 'Posters, thumbnails, banners, or visual assets (plus optional video)',
    titleLabel: 'Design Request Title',
    titlePlaceholder: 'e.g. Open House Poster & Social Pack',
    requireAcademicUnit: false,
    showRequesterField: true,
    requesterLabel: 'Unit / Organization',
    requesterPlaceholder: 'e.g. CTL, Student Affairs, Marketing',
    showEventDate: false,
    eventDateLabel: 'Event Date',
    defaultServices: ['Graphic Design'],
    defaultVideoCount: 0,
    videosRequired: false,
    showLecturerFeedbackByDefault: false,
    recommendedRoles: [
      'Graphic Designer',
      'Copywriter',
      'Main Editor / Videographer',
      'Assistant Editor',
    ],
    badgeClass: 'border-violet-200 bg-violet-50 text-violet-800',
    dotClass: 'bg-violet-500',
  },
  {
    value: 'Social Media',
    label: 'Social Media',
    shortLabel: 'Social Media',
    description: 'Reels, Shorts, social posts, carousels, and captions',
    titleLabel: 'Content / Campaign Title',
    titlePlaceholder: 'e.g. CTL Tips Reel or Open House IG Carousel',
    requireAcademicUnit: false,
    showRequesterField: true,
    requesterLabel: 'Collaborating Unit',
    requesterPlaceholder: 'e.g. Marketing, Student Affairs, UPH Library',
    defaultRequester: 'CTL',
    showEventDate: true,
    eventDateLabel: 'Target Publish Date',
    defaultServices: ['Video Editing', 'Copywriting'],
    defaultVideoCount: 1,
    videosRequired: false,
    showLecturerFeedbackByDefault: false,
    recommendedRoles: [
      'Main Editor / Videographer',
      'Copywriter',
      'Graphic Designer',
      'Assistant Editor',
      'Documenter / Photographer',
      'Instructional Designer',
    ],
    badgeClass: 'border-cyan-200 bg-cyan-50 text-cyan-800',
    dotClass: 'bg-cyan-600',
  },
  {
    value: 'Other DCS Projects',
    label: 'Other DCS Projects',
    shortLabel: 'Other DCS',
    description: 'Grant videos, profile videos, or other one-off DCS requests',
    titleLabel: 'Project Title',
    titlePlaceholder: 'e.g. Grant Video – Innovation Fund 2026',
    requireAcademicUnit: false,
    showRequesterField: true,
    requesterLabel: 'Unit / Organization',
    requesterPlaceholder: 'e.g. Research & Grant Office, Registrar Office',
    showEventDate: false,
    eventDateLabel: 'Event Date',
    defaultServices: [],
    defaultVideoCount: 0,
    videosRequired: false,
    showLecturerFeedbackByDefault: false,
    recommendedRoles: [
      'Main Editor / Videographer',
      'Assistant Editor',
      'Assistant Videographer',
      'Sound Engineer',
      'Graphic Designer',
      'Instructional Designer',
      'Presenter / Trainer',
      'Copywriter',
    ],
    badgeClass: 'border-teal-200 bg-teal-50 text-teal-800',
    dotClass: 'bg-teal-500',
  },
];

const CONFIG_BY_VALUE = new Map<string, CategoryConfig>(
  CATEGORY_CONFIGS.map(c => [c.value, c]),
);

/** Resolve a category string safely, defaulting legacy/null rows to Course Video. */
export function getCategoryConfig(category?: string | null): CategoryConfig {
  return (category && CONFIG_BY_VALUE.get(category)) || CATEGORY_CONFIGS[0];
}

export function normalizeCategory(category?: string | null): ProjectCategory {
  return getCategoryConfig(category).value;
}

/** Resolve work_scope safely, falling back to legacy `project_type` for unmigrated rows. */
export function normalizeWorkScope(
  workScope?: string[] | null,
  legacyProjectType?: string | null,
): string[] {
  if (Array.isArray(workScope) && workScope.length > 0) return workScope;
  if (legacyProjectType === 'Translation') return ['Translation'];
  if (legacyProjectType === 'Animation') return ['Animation'];
  return ['Taping', 'Video Editing'];
}

const VIDEO_PRODUCING_SERVICES = new Set<string>([
  'Video Editing',
  'AI Video Editing',
  'Audio Editing',
  'Animation',
  'Translation',
]);

/** Whether the Videos list card should be active for a given category + selected services. */
export function shouldShowVideosFor(
  category: ProjectCategory,
  workScope: readonly string[],
): boolean {
  const cfg = getCategoryConfig(category);
  if (cfg.videosRequired) return true;
  return workScope.some(s => VIDEO_PRODUCING_SERVICES.has(s));
}

/**
 * True when a project is purely Translation/Subtitling of existing footage — produces no
 * new video runtime minutes (AI_README §8 / StackedWorkloadChart rule).
 */
export function isTranslationOnlyProject(project?: {
  project_type?: string | null;
  work_scope?: string[] | null;
} | null): boolean {
  if (!project) return false;
  if (Array.isArray(project.work_scope) && project.work_scope.length > 0) {
    return (
      project.work_scope.includes('Translation') &&
      !project.work_scope.some(
        s => s === 'Taping' || s === 'Video Editing' || s === 'AI Video Editing' || s === 'Animation',
      )
    );
  }
  return project.project_type === 'Translation';
}

/** Keep legacy `project_type` populated for backwards compatibility with older queries/exports. */
export function deriveLegacyProjectType(
  category: ProjectCategory,
  workScope: readonly string[],
): string {
  if (isTranslationOnlyProject({ work_scope: [...workScope] })) return 'Translation';
  if (category === 'Course Video' && workScope.includes('Animation') && !workScope.includes('Taping')) {
    return 'Animation';
  }
  if (category === 'Course Video') return 'Taping and Editing';
  return category;
}

/**
 * Service -> Recommended project roles map.
 * Used so the Team Member role dropdown dynamically surfaces the exact roles needed
 * for whichever services are ticked above (while keeping every other role accessible).
 */
export const SERVICE_RECOMMENDED_ROLES: Record<WorkService, readonly ProjectRole[]> = {
  Taping: ['Main Editor / Videographer', 'Assistant Videographer', 'Sound Engineer'],
  'Video Editing': ['Main Editor / Videographer', 'Assistant Editor'],
  'AI Video Editing': ['Main Editor / Videographer', 'Assistant Editor'],
  'Audio Editing': ['Sound Engineer'],
  Animation: ['Main Editor / Videographer', 'Assistant Editor'],
  Translation: ['Main Editor / Videographer', 'Assistant Editor'],
  'Live Streaming': ['Live Stream Operator', 'Assistant Videographer', 'Sound Engineer'],
  'Event Documentation': ['Documenter / Photographer', 'Assistant Videographer'],
  'Graphic Design': ['Graphic Designer'],
  'Materials Preparation': ['Instructional Designer', 'Graphic Designer'],
  Presenting: ['Presenter / Trainer', 'Instructional Designer'],
  Copywriting: ['Copywriter', 'Instructional Designer'],
};

/**
 * Split all project roles into recommended vs. other roles for smart pickers.
 * When `workScope` has selected services, recommendations react dynamically to those
 * services (keeping Instructional Designer up front for Course Video); when empty,
 * falls back to the category's default recommendations.
 */
export function roleGroupsForCategory(
  category: string | null | undefined,
  allRoles: readonly ProjectRole[],
  workScope?: readonly string[],
): { recommended: ProjectRole[]; other: ProjectRole[] } {
  const cfg = getCategoryConfig(category);

  if (workScope && workScope.length > 0) {
    const recSet = new Set<ProjectRole>();
    if (cfg.value === 'Course Video') {
      recSet.add('Instructional Designer');
    }
    for (const service of workScope) {
      const matched = SERVICE_RECOMMENDED_ROLES[service as WorkService];
      if (!matched) continue;
      for (const role of matched) recSet.add(role);
    }
    if (recSet.size > 0) {
      // Preserve a clean, predictable display order: category-preferred roles first, then any additional matched roles.
      const ordered = [
        ...cfg.recommendedRoles.filter(r => recSet.has(r)),
        ...allRoles.filter(r => recSet.has(r) && !cfg.recommendedRoles.includes(r)),
      ];
      return {
        recommended: ordered,
        other: allRoles.filter(r => !recSet.has(r)),
      };
    }
  }

  const recSet = new Set<ProjectRole>(cfg.recommendedRoles);
  return {
    recommended: cfg.recommendedRoles,
    other: allRoles.filter(r => !recSet.has(r)),
  };
}

/** Dropdown options for Category filters on Dashboard and Analytics. */
export const CATEGORY_FILTER_OPTIONS = CATEGORY_CONFIGS.map(c => ({
  value: c.value,
  label: c.label,
}));

/**
 * Service -> Project Role auto-suggestion rules for `/projects/new`.
 * A role is ONLY auto-assigned when:
 *   1) At least one `triggerServices` value is selected in `work_scope`, AND
 *   2) Exactly ONE staff member has `profiles.default_project_role === role`.
 * If 0 or 2+ people share that specialty, no default is applied (manual pick).
 */
export const SERVICE_AUTO_ROLE_RULES: readonly {
  role: ProjectRole;
  triggerServices: readonly WorkService[];
  description: string;
}[] = [
  {
    role: 'Sound Engineer',
    triggerServices: ['Taping', 'Audio Editing'],
    description: 'Auto-suggested when Taping or Audio Editing is selected',
  },
  {
    role: 'Graphic Designer',
    triggerServices: ['Graphic Design'],
    description: 'Auto-suggested when Graphic Design is selected',
  },
  {
    role: 'Live Stream Operator',
    triggerServices: ['Live Streaming'],
    description: 'Auto-suggested when Live Streaming is selected',
  },
  {
    role: 'Documenter / Photographer',
    triggerServices: ['Event Documentation'],
    description: 'Auto-suggested when Event Documentation is selected',
  },
];

export const SPECIALIST_DEFAULT_ROLES: readonly ProjectRole[] = SERVICE_AUTO_ROLE_RULES.map(
  r => r.role,
);

/**
 * Returns `role -> profileId` ONLY for roles held by exactly one staff member.
 * Roles with 0 or 2+ holders are intentionally omitted (no single default).
 */
export function resolveUniqueAutoRoleOwners(
  profiles: readonly { id: string; default_project_role?: string | null }[],
): Map<ProjectRole, string> {
  const buckets = new Map<ProjectRole, string[]>();
  for (const rule of SERVICE_AUTO_ROLE_RULES) {
    buckets.set(rule.role, []);
  }
  for (const p of profiles) {
    if (!p.default_project_role) continue;
    const list = buckets.get(p.default_project_role as ProjectRole);
    if (list) list.push(p.id);
  }
  const unique = new Map<ProjectRole, string>();
  for (const [role, ids] of buckets.entries()) {
    if (ids.length === 1) unique.set(role, ids[0]);
  }
  return unique;
}

/** Fallback Graphic Design subcategories used only if `design_types` table is not yet migrated. */
export const DEFAULT_DESIGN_TYPES: readonly string[] = [
  'Presentation Template',
  'e-Book / e-Module',
  'Flyer / Poster',
  'Infographic',
  'Website',
  'Newsletter',
  'Certificate',
  'Course Card',
  'Other Graphic Design',
];

/**
 * Orders Graphic Design subcategories cleanly: canonical items in their preferred order,
 * any custom admin-added items alphabetically next, and "Other ..." always pinned last.
 */
export function sortDesignTypes(names: readonly string[]): string[] {
  const rank = new Map(DEFAULT_DESIGN_TYPES.map((n, i) => [n.toLowerCase(), i]));
  return [...names].sort((a, b) => {
    const aOther = /^other\b/i.test(a.trim());
    const bOther = /^other\b/i.test(b.trim());
    if (aOther !== bOther) return aOther ? 1 : -1;
    const ra = rank.get(a.toLowerCase());
    const rb = rank.get(b.toLowerCase());
    if (ra != null && rb != null) return ra - rb;
    if (ra != null) return -1;
    if (rb != null) return 1;
    return a.localeCompare(b);
  });
}

export const DESIGN_OUTPUT_MEDIA = ['Digital', 'Print', 'Digital & Print'] as const;
export type DesignOutputMedium = (typeof DESIGN_OUTPUT_MEDIA)[number];

/** Fallback University Units list used only if `university_units` table is not yet migrated. */
export const DEFAULT_UNIVERSITY_UNITS: readonly string[] = [
  'Center for Teaching & Learning (CTL)',
  'Chapel Department',
  'Human Resources (HR)',
  'IT / Infrastructure',
  'Library',
  'Marketing & Communications',
  'Registrar Office',
  'Student Affairs',
];

/**
 * True when a project's services indicate every video is AI-produced (AI Video Editing
 * selected, and neither Taping nor Audio Editing selected).
 */
export function isProjectAiOnly(workScope: string[] | null | undefined): boolean {
  if (!workScope || workScope.length === 0) return false;
  return (
    workScope.includes('AI Video Editing') &&
    !workScope.includes('Taping') &&
    !workScope.includes('Audio Editing')
  );
}

/**
 * True when a single video is AI-produced — either toggled per-video (`videos.is_ai_video`)
 * or inherited from an AI-only project. AI videos skip Taping and Sound Engineer queues.
 */
export function isVideoAi(
  video: { is_ai_video?: boolean | null } | null | undefined,
  workScope: string[] | null | undefined,
): boolean {
  return Boolean(video?.is_ai_video) || isProjectAiOnly(workScope);
}

/** Category-tailored deliverable types (with live Admin design_types merged in). */
export function deliverableTypesForCategory(
  category: string | null | undefined,
  adminDesignTypes: readonly string[] = DEFAULT_DESIGN_TYPES,
): string[] {
  const cat = normalizeCategory(category);
  const designList = adminDesignTypes.length > 0 ? [...adminDesignTypes] : [...DEFAULT_DESIGN_TYPES];

  switch (cat) {
    case 'Graphic Design':
      return Array.from(new Set([...designList, 'Copywriting / Caption', 'Other Deliverable']));
    case 'Workshop':
      return Array.from(
        new Set([
          'Slide Deck / Presentation',
          'Handout / Workbook',
          'Certificate',
          'Event Photo Set',
          'Attendance / Survey Form',
          'Poster / Banner',
          'Live Stream',
          ...designList,
          'Other Deliverable',
        ]),
      );
    case 'Event Documentation':
      return Array.from(
        new Set([
          'Event Photo Set',
          'Raw Footage Archive',
          'Highlight Reel',
          'Live Stream',
          'Social Recap Post',
          'Poster / Banner',
          'Other Deliverable',
        ]),
      );
    case 'Podcast':
      return Array.from(
        new Set([
          'Episode Thumbnail / Cover Art',
          'Show Notes / Transcript',
          'Social Audiogram / Clip',
          'Live Stream',
          'Copywriting / Caption',
          ...designList,
          'Other Deliverable',
        ]),
      );
    case 'Social Media':
      return Array.from(
        new Set([
          'IG Carousel',
          'Static Social Post',
          'Story Set',
          'Copywriting / Caption',
          'Thumbnail / Cover',
          'Campaign Calendar',
          ...designList,
          'Other Deliverable',
        ]),
      );
    default:
      return Array.from(
        new Set([
          ...designList,
          'Slide Deck / Presentation',
          'Copywriting / Caption',
          'Event Photo Set',
          'Live Stream',
          'Other Deliverable',
        ]),
      );
  }
}

export const SOCIAL_PLATFORM_OPTIONS = [
  'Instagram Reels',
  'Instagram Feed / Carousel',
  'Instagram Story',
  'TikTok',
  'YouTube Shorts',
  'YouTube',
  'LinkedIn',
  'Website / Banner',
] as const;

export const EVENT_COVERAGE_OPTIONS = [
  'Photo Documentation',
  'Video Documentation',
  'Live Streaming',
  'Same-Day / Highlight Edit',
] as const;

export const PODCAST_FORMAT_OPTIONS = [
  'Video + Audio Podcast',
  'Audio-Only Podcast',
  'Live Streamed Podcast',
] as const;
