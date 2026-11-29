// src/lib/reports/metrics.ts
//
// One implementation of every figure the app reports, so a report can never contradict
// the dashboard it was generated from.
//
// The rules encoded here are the ones AI_README treats as load-bearing. They are stated
// once, here, rather than re-derived per surface:
//
//   §8  Editing credit is per VIDEO (`videos.main_editor_id`), never per project
//       assignment. Sound engineers have no per-video credit and are credited for every
//       completed video in the projects they are assigned to — their minutes therefore
//       OVERLAP the editors' rather than adding to them, and the two must never be summed.
//   §9  A project is complete when its status is 'Done' OR a feedback form exists.
//       Active workload excludes Pending/Cancelled projects and Done videos.
//   §11 A video's deadline is its own `due_date`, else the project's. Delivery is the
//       FIRST hand-off (`delivered_at`), which is NULL for everything predating July 2026
//       and must be reported as "not tracked" rather than assumed punctual.
//   §15 "Completed" means the lecturer approved it. "Delivered" means it first reached
//       the lecturer. They are different populations and are never used as synonyms.

import { endOfDay, parseISO } from 'date-fns';
import { deadlineFor } from '@/lib/dates';
import {
    PROJECT_CATEGORY_VALUES,
    isVideoAi,
    normalizeCategory,
    type ProjectCategory,
} from '@/lib/project-categories';

// ---------------------------------------------------------------------------
// Row shapes — the minimum each calculation needs, so callers can select narrowly
// ---------------------------------------------------------------------------

export interface MetricVideo {
    id?: number | null;
    status: string;
    duration_minutes?: number | null;
    duration_seconds?: number | null;
    main_editor_id?: string | null;
    due_date?: string | null;
    delivered_at?: string | null;
    completed_at?: string | null;
    audio_done?: boolean | null;
    is_ai_video?: boolean | null;
    video_link?: string | null;
    has_english_subtitle?: boolean | null;
    has_indonesian_subtitle?: boolean | null;
}

export interface MetricDeliverable {
    id?: number | null;
    title?: string | null;
    deliverable_type?: string | null;
    assignee_id?: string | null;
    status: string;
    due_date?: string | null;
    delivered_at?: string | null;
    completed_at?: string | null;
}

export interface MetricProject {
    id: number;
    course_name?: string | null;
    status?: string | null;
    due_date?: string | null;
    term_id?: number | string | null;
    faculty_id?: number | string | null;
    project_type?: string | null;
    project_category?: string | null;
    work_scope?: string[] | null;
    requester_name?: string | null;
    faculties?: { name?: string | null; short_name?: string | null } | null;
    prodi?: { name?: string | null } | null;
    lecturers?: { name?: string | null } | null;
    terms?: { name?: string | null } | null;
    videos?: MetricVideo[] | null;
    project_deliverables?: MetricDeliverable[] | null;
    project_assignments?: { profile_id: string; role: string }[] | null;
    feedback_submission?: FeedbackRow | FeedbackRow[] | null;
}

export interface FeedbackRow {
    submitted_at?: string | null;
    created_at?: string | null;
    rating_final_product?: number | null;
    rating_pre_production?: number | null;
    rating_communication?: number | null;
    rating_quality?: number | null;
    rating_timeliness?: number | null;
    /** "I would recommend this video production service to my colleagues." */
    rating_recommendation?: number | null;
    /** "Are there any service aspects that you think need improvement?" — a Yes/No. */
    needs_improvement?: boolean | null;
    /** Qualitative response when lecturer noted aspects to improve. */
    improvement_aspects?: string | null;
    /** General qualitative feedback / comments about the overall experience. */
    overall_experience_comments?: string | null;
}

// ---------------------------------------------------------------------------
// The three state rules (§9)
// ---------------------------------------------------------------------------

/** PostgREST returns a one-to-one embed as an object, but has historically returned an array. */
export function firstFeedback(project: MetricProject): FeedbackRow | null {
    const fb = project.feedback_submission;
    if (!fb) return null;
    return Array.isArray(fb) ? fb[0] ?? null : fb;
}

/** §9 — 'Done', or a feedback form has been submitted. */
export function isProjectCompleted(project: MetricProject): boolean {
    return project.status === 'Done' || Boolean(firstFeedback(project)?.submitted_at);
}

/** Pending or Cancelled — real work that is not in production. */
export function isProjectParked(project: MetricProject): boolean {
    return !isProjectCompleted(project) && ['Pending', 'Cancelled'].includes(project.status || 'Active');
}

/** Neither completed nor parked: work actually moving. */
export function isProjectOngoing(project: MetricProject): boolean {
    return !isProjectCompleted(project) && !isProjectParked(project);
}

/** §15 — a video the lecturer has approved. */
export const isVideoCompleted = (video: MetricVideo) => video.status === 'Done';

/** §15 — a video already handed over to the lecturer (in Review, Done, or carrying a delivery stamp). */
export const isVideoDelivered = (video: MetricVideo) =>
    video.delivered_at != null || video.status === 'Review' || video.status === 'Done';

/** §15 — handed over to the lecturer and still awaiting final approval. */
export const isVideoAwaitingApproval = (video: MetricVideo) => video.status === 'Review';

/** §15 — not yet completed, in a project that is neither parked nor finished. */
export function isVideoInProduction(video: MetricVideo, project: MetricProject): boolean {
    return !isVideoCompleted(video) && !isProjectParked(project) && !isProjectCompleted(project);
}

/**
 * Resolves the best available completion timestamp for a video:
 * `videos.completed_at` (stamped by DB trigger) first, then the latest `'Approved'`
 * entry from `video_feedback_log` when provided.
 */
export function videoCompletedTimestamp(
    video: MetricVideo,
    approvedAtByVideo?: Map<number, number>,
): number | null {
    if (video.completed_at) {
        const ts = parseISO(video.completed_at).getTime();
        if (!Number.isNaN(ts)) return ts;
    }
    if (video.id != null && approvedAtByVideo) {
        const ts = approvedAtByVideo.get(video.id);
        if (ts != null) return ts;
    }
    return null;
}

/**
 * Checks whether a single video has delivery or completion activity inside `[fromMs, toMs]`.
 *
 * When `fallbackInWindowTerm` is true (e.g., an academic-year activity window and the parent
 * project belongs to a term of that year), legacy undated `Done` videos with neither
 * `delivered_at` nor `completed_at` still count so historical in-year work is never dropped.
 */
export function videoInActivityWindow(
    video: MetricVideo,
    project: MetricProject,
    options: {
        fromMs: number | null;
        toMs: number | null;
        approvedAtByVideo?: Map<number, number>;
        includeActiveQueue?: boolean;
        fallbackInWindowTerm?: boolean;
    },
): boolean {
    const { fromMs, toMs, approvedAtByVideo, includeActiveQueue, fallbackInWindowTerm } = options;
    const inRange = (ts: number | null) => {
        if (ts == null) return false;
        if (fromMs != null && ts < fromMs) return false;
        if (toMs != null && ts > toMs) return false;
        return true;
    };

    const deliveredTs = video.delivered_at ? parseISO(video.delivered_at).getTime() : null;
    const completedTs = videoCompletedTimestamp(video, approvedAtByVideo);

    if (inRange(deliveredTs) || inRange(completedTs)) return true;

    // Live work currently in production is shown in active/current activity windows
    if (includeActiveQueue && isVideoInProduction(video, project)) return true;

    // Undated legacy Done videos from projects actually belonging to the selected year's terms
    if (
        fallbackInWindowTerm &&
        isVideoCompleted(video) &&
        deliveredTs == null &&
        completedTs == null
    ) {
        return true;
    }

    return false;
}

/**
 * Filters a project list down to only the videos active/delivered/completed within an
 * Activity Period window `[from, to]`, regardless of the parent project's `term_id`.
 * Projects with zero matching videos are dropped unless they are 0-video non-video projects
 * belonging to `fallbackTermIds` (so Graphic Design / Events don't vanish in year-level sheets).
 */
export function filterProjectsByActivityPeriod<T extends MetricProject>(
    projects: T[],
    options: {
        from: string | null;
        to: string | null;
        approvedAtByVideo?: Map<number, number>;
        includeActiveQueue?: boolean;
        fallbackTermIds?: number[];
    },
): T[] {
    const fromMs = options.from ? parseISO(options.from).getTime() : null;
    const toMs = options.to ? endOfDay(parseISO(options.to)).getTime() : null;
    const fallbackSet = new Set(options.fallbackTermIds ?? []);

    const result: T[] = [];
    for (const project of projects) {
        const termNum = project.term_id != null ? Number(project.term_id) : null;
        const fallbackInWindowTerm = termNum != null && fallbackSet.has(termNum);
        const allVideos = project.videos ?? [];

        if (allVideos.length === 0) {
            if (fallbackInWindowTerm) result.push(project);
            continue;
        }

        const matchedVideos = allVideos.filter(v =>
            videoInActivityWindow(v, project, {
                fromMs,
                toMs,
                approvedAtByVideo: options.approvedAtByVideo,
                includeActiveQueue: options.includeActiveQueue,
                fallbackInWindowTerm,
            }),
        );

        if (matchedVideos.length > 0) {
            result.push({ ...project, videos: matchedVideos });
        }
    }

    return result;
}

/** Minutes, from the two columns videos store them in. */
export function runtimeMinutes(video: MetricVideo): number {
    return (video.duration_minutes ?? 0) + (video.duration_seconds ?? 0) / 60;
}

// ---------------------------------------------------------------------------
// Punctuality (§11)
// ---------------------------------------------------------------------------

export type Punctuality = 'on-time' | 'late' | 'not-tracked';

/**
 * Whether a video reached the lecturer by its deadline.
 *
 * `not-tracked` when there is no delivery date or no deadline — never guessed. Reporting
 * an undated hand-off as on time is how an earlier version of the analytics produced a
 * confident 11% team punctuality figure that meant nothing.
 */
export function punctuality(video: MetricVideo, project: MetricProject): Punctuality {
    const deadline = deadlineFor(video, project);
    if (!video.delivered_at || !deadline) return 'not-tracked';

    // A deadline counts as met through the END of that day. Comparing date strings would
    // be simpler and wrong: `delivered_at` is a TIMESTAMPTZ, so a hand-off at 23:00 local
    // on the deadline day can already carry the next day's UTC date and would be recorded
    // as late. This is the analytics page's original comparison, kept because it is the
    // more careful of the two.
    return parseISO(video.delivered_at).getTime() <= endOfDay(parseISO(deadline)).getTime()
        ? 'on-time'
        : 'late';
}

export interface PunctualitySummary {
    onTime: number;
    late: number;
    notTracked: number;
    /** Percentage of MEASURABLE deliveries that were on time. Null when none are. */
    rate: number | null;
}

export function summarisePunctuality(
    pairs: { video: MetricVideo; project: MetricProject }[],
): PunctualitySummary {
    let onTime = 0, late = 0, notTracked = 0;
    for (const { video, project } of pairs) {
        const p = punctuality(video, project);
        if (p === 'on-time') onTime++;
        else if (p === 'late') late++;
        else notTracked++;
    }
    const measurable = onTime + late;
    return { onTime, late, notTracked, rate: measurable > 0 ? (onTime / measurable) * 100 : null };
}

// ---------------------------------------------------------------------------
// Per-member credit (§8)
// ---------------------------------------------------------------------------

export interface EditorCredit {
    completedVideos: number;
    /** Completed studio/regular videos (`!isVideoAi`). */
    studioCompletedVideos: number;
    /** Completed AI-produced videos (`isVideoAi`). */
    aiCompletedVideos: number;
    /** Handed over to lecturer (`Review`), awaiting final sign-off — separate from completed (§15). */
    deliveredAwaitingApproval: number;
    /** Recorded runtime of videos currently sitting in `Review`. */
    deliveredAwaitingApprovalMinutes: number;
    videosInProduction: number;
    /** Minutes of COMPLETED video only — work in production has no final runtime. */
    minutesCompleted: number;
    punctuality: PunctualitySummary;
    /**
     * Distinct projects this person is credited on, most videos first.
     *
     * `completed + inProduction` does NOT have to equal `credited`: a video in a Pending or
     * Cancelled project is neither. Keeping the three separate is what lets a bar chart
     * show completed and in-production segments whose totals match the headline figures,
     * with parked work visible as the gap rather than silently folded into either.
     */
    projects: {
        project: MetricProject;
        credited: number;
        completed: number;
        inProduction: number;
    }[];
    faculties: string[];
}

/**
 * What one editor is credited with, read strictly from `videos.main_editor_id`.
 *
 * Deliberately ignores `project_assignments`: a project's Main Editor only seeds the
 * default on each video, and a per-video override moves the credit with it (§8). Using
 * the assignment here would credit an editor for videos somebody else actually cut.
 */
export function editorCredit(projects: MetricProject[], profileId: string): EditorCredit {
    const pairs: { video: MetricVideo; project: MetricProject }[] = [];
    const byProject = new Map<
        number,
        { project: MetricProject; credited: number; completed: number; inProduction: number }
    >();
    const faculties = new Set<string>();

    for (const project of projects) {
        for (const video of project.videos ?? []) {
            if (video.main_editor_id !== profileId) continue;
            pairs.push({ video, project });

            const row = byProject.get(project.id)
                ?? { project, credited: 0, completed: 0, inProduction: 0 };
            row.credited++;
            if (isVideoCompleted(video)) row.completed++;
            else if (isVideoInProduction(video, project)) row.inProduction++;
            byProject.set(project.id, row);

            const faculty = project.faculties?.name ?? project.requester_name;
            if (faculty) faculties.add(faculty);
        }
    }

    const completed = pairs.filter(p => isVideoCompleted(p.video));
    const aiCompletedVideos = completed.filter(p => isVideoAi(p.video, p.project.work_scope)).length;
    const studioCompletedVideos = completed.length - aiCompletedVideos;
    const delivered = pairs.filter(p => isVideoDelivered(p.video));
    const awaitingApproval = pairs.filter(
        p => isVideoAwaitingApproval(p.video) && isVideoInProduction(p.video, p.project),
    );
    const deliveredAwaitingApproval = awaitingApproval.length;
    const deliveredAwaitingApprovalMinutes = awaitingApproval.reduce(
        (sum, p) => sum + runtimeMinutes(p.video),
        0,
    );

    return {
        completedVideos: completed.length,
        studioCompletedVideos,
        aiCompletedVideos,
        deliveredAwaitingApproval,
        deliveredAwaitingApprovalMinutes,
        videosInProduction: pairs.filter(p => isVideoInProduction(p.video, p.project)).length,
        minutesCompleted: completed.reduce((sum, p) => sum + runtimeMinutes(p.video), 0),
        // Punctuality is measured on all handed-over videos (matching Analytics On-Time table).
        punctuality: summarisePunctuality(delivered),
        projects: [...byProject.values()].sort((a, b) => b.credited - a.credited),
        faculties: [...faculties].sort(),
    };
}

export interface ProjectRoleCredit {
    projects: { project: MetricProject; completed: number; inProduction: number }[];
    completedVideos: number;
    videosInProduction: number;
    minutesCompleted: number;
    faculties: string[];
}

/**
 * What someone assigned to a PROJECT is credited with — sound engineers, instructional
 * designers, assistants.
 *
 * These roles have no per-video column, so credit is project-wide: every video in a
 * project they are assigned to. That means these minutes overlap the editors' rather
 * than adding to them — the same video is counted for both roles — and a team total must
 * never sum the two (§8).
 */
export function projectRoleCredit(
    projects: MetricProject[],
    profileId: string,
    /**
     * One role, or several treated as one.
     *
     * Several is not the same as adding up the single-role results: somebody who is both
     * Assistant Editor and Assistant Videographer on the same project would have that
     * project — and every video in it — counted twice. Taking the union of the projects
     * first is the only way "assistant editors and videographers" can be one figure.
     */
    role: string | string[],
): ProjectRoleCredit {
    const roles = Array.isArray(role) ? role : [role];
    const rows: { project: MetricProject; completed: number; inProduction: number }[] = [];
    const faculties = new Set<string>();
    let completedVideos = 0, videosInProduction = 0, minutesCompleted = 0;

    for (const project of projects) {
        const assigned = (project.project_assignments ?? [])
            .some(a => a.profile_id === profileId && roles.includes(a.role));
        if (!assigned) continue;

        let completed = 0, inProduction = 0;
        for (const video of project.videos ?? []) {
            if (isVideoCompleted(video)) {
                completed++;
                minutesCompleted += runtimeMinutes(video);
            } else if (isVideoInProduction(video, project)) {
                inProduction++;
            }
        }
        completedVideos += completed;
        videosInProduction += inProduction;
        rows.push({ project, completed, inProduction });

        const faculty = project.faculties?.name ?? project.requester_name;
        if (faculty) faculties.add(faculty);
    }

    return {
        projects: rows.sort((a, b) => (b.completed + b.inProduction) - (a.completed + a.inProduction)),
        completedVideos,
        videosInProduction,
        minutesCompleted,
        faculties: [...faculties].sort(),
    };
}

export interface DeliverableCredit {
    completed: number;
    inReview: number;
    inProgress: number;
    total: number;
    byType: { type: string; completed: number; total: number }[];
    projects: { project: MetricProject; completed: number; total: number }[];
}

/**
 * Non-video deliverable credit for one member (`project_deliverables.assignee_id`).
 * Strictly separate from video runtime minutes (AI_README §16).
 */
export function deliverableCredit(projects: MetricProject[], profileId: string): DeliverableCredit {
    let completed = 0;
    let inReview = 0;
    let inProgress = 0;
    const typeMap = new Map<string, { type: string; completed: number; total: number }>();
    const projRows: { project: MetricProject; completed: number; total: number }[] = [];

    for (const project of projects) {
        const items = (project.project_deliverables ?? []).filter(d => d.assignee_id === profileId);
        if (items.length === 0) continue;

        let pDone = 0;
        for (const item of items) {
            const type = item.deliverable_type?.trim() || 'Other';
            const tRow = typeMap.get(type) ?? { type, completed: 0, total: 0 };
            tRow.total++;
            if (item.status === 'Done') {
                completed++;
                pDone++;
                tRow.completed++;
            } else if (item.status === 'Review') {
                inReview++;
            } else if (!isProjectParked(project)) {
                inProgress++;
            }
            typeMap.set(type, tRow);
        }

        projRows.push({ project, completed: pDone, total: items.length });
    }

    return {
        completed,
        inReview,
        inProgress,
        total: completed + inReview + inProgress,
        byType: [...typeMap.values()].sort((a, b) => b.total - a.total),
        projects: projRows.sort((a, b) => b.total - a.total),
    };
}

/**
 * Team-wide non-video deliverables summary across a set of projects (Graphic Design,
 * slide decks, event photography, copy). Kept strictly separate from video runtime (§16).
 */
export function teamDeliverableSummary(projects: MetricProject[]): DeliverableCredit {
    let completed = 0;
    let inReview = 0;
    let inProgress = 0;
    const typeMap = new Map<string, { type: string; completed: number; total: number }>();
    const projRows: { project: MetricProject; completed: number; total: number }[] = [];

    for (const project of projects) {
        const items = project.project_deliverables ?? [];
        if (items.length === 0) continue;

        let pDone = 0;
        for (const item of items) {
            const type = item.deliverable_type?.trim() || 'Other';
            const tRow = typeMap.get(type) ?? { type, completed: 0, total: 0 };
            tRow.total++;
            if (item.status === 'Done') {
                completed++;
                pDone++;
                tRow.completed++;
            } else if (item.status === 'Review') {
                inReview++;
            } else if (!isProjectParked(project)) {
                inProgress++;
            }
            typeMap.set(type, tRow);
        }

        projRows.push({ project, completed: pDone, total: items.length });
    }

    return {
        completed,
        inReview,
        inProgress,
        total: completed + inReview + inProgress,
        byType: [...typeMap.values()].sort((a, b) => b.total - a.total),
        projects: projRows.sort((a, b) => b.total - a.total),
    };
}

// ---------------------------------------------------------------------------
// Revisions & First-Pass Approval (§11 — anchors rate to external revisions)
// ---------------------------------------------------------------------------

export interface RevisionLogSample {
    video_id: number;
    author_type?: string | null;
    visibility?: string | null;
}

export interface RevisionQualitySummary {
    /** Completed videos in the population. */
    completedVideos: number;
    /** Completed videos approved without any external Lecturer/Requester revision. */
    firstPassCompleted: number;
    /** Percentage 0–100 of completed videos approved on first pass externally (null if 0 completed). */
    firstPassRate: number | null;
    /** Total external Lecturer/Requester revision requests across all videos in scope. */
    externalRounds: number;
    /** Distinct videos that needed at least one external revision. */
    videosWithExternalRevision: number;
    /** Total internal Instructional Designer / Admin QC revision rounds. */
    internalRounds: number;
}

export function summariseRevisions(
    videos: readonly MetricVideo[],
    revisionLogs: readonly RevisionLogSample[],
): RevisionQualitySummary {
    const allIds = new Set<number>();
    const completedIds = new Set<number>();

    for (const v of videos) {
        if (v.id == null) continue;
        allIds.add(v.id);
        if (isVideoCompleted(v)) completedIds.add(v.id);
    }

    let externalRounds = 0;
    let internalRounds = 0;
    const extRevisedIds = new Set<number>();

    for (const log of revisionLogs) {
        if (!allIds.has(log.video_id)) continue;
        const isInternal =
            log.visibility === 'internal' ||
            log.author_type === 'id' ||
            log.author_type === 'admin';
        if (isInternal) {
            internalRounds++;
        } else {
            externalRounds++;
            extRevisedIds.add(log.video_id);
        }
    }

    let revisedCompleted = 0;
    for (const id of completedIds) {
        if (extRevisedIds.has(id)) revisedCompleted++;
    }

    const completedVideos = completedIds.size;
    const firstPassCompleted = Math.max(0, completedVideos - revisedCompleted);
    const firstPassRate =
        completedVideos > 0 ? (firstPassCompleted / completedVideos) * 100 : null;

    return {
        completedVideos,
        firstPassCompleted,
        firstPassRate,
        externalRounds,
        videosWithExternalRevision: extRevisedIds.size,
        internalRounds,
    };
}

// ---------------------------------------------------------------------------
// Completeness — the two senses, kept separate on purpose
// ---------------------------------------------------------------------------

export interface DeliverableCompleteness {
    projects: number;
    fullyDelivered: number;
    withEnglishSubtitles: number;
    withIndonesianSubtitles: number;
    withLink: number;
    completedVideos: number;
}

/**
 * What actually reached the lecturer: did every promised video ship, with its subtitles
 * and its link. About the product, and the half of the completeness story a boss cares
 * about.
 */
export function deliverableCompleteness(projects: MetricProject[]): DeliverableCompleteness {
    let fullyDelivered = 0, en = 0, id = 0, link = 0, completedVideos = 0;

    for (const project of projects) {
        const videos = project.videos ?? [];
        if (videos.length > 0 && videos.every(isVideoCompleted)) fullyDelivered++;
        for (const video of videos) {
            if (!isVideoCompleted(video)) continue;
            completedVideos++;
            if (video.has_english_subtitle) en++;
            if (video.has_indonesian_subtitle) id++;
            if (video.video_link) link++;
        }
    }

    return {
        projects: projects.length,
        fullyDelivered,
        withEnglishSubtitles: en,
        withIndonesianSubtitles: id,
        withLink: link,
        completedVideos,
    };
}

export interface TrackerCompleteness {
    videos: number;
    withEditor: number;
    withDuration: number;
    withDeliveryDate: number;
}

/**
 * How well the tracker itself is filled in — the half of the story the TEAM acts on.
 *
 * Reported because every gap here silently weakens a figure elsewhere: a video with no
 * duration is missing from runtime totals, one with no editor is credited to nobody, and
 * one with no delivery date cannot be counted on time or late.
 */
export function trackerCompleteness(projects: MetricProject[]): TrackerCompleteness {
    return videoCompleteness(projects.flatMap(project => project.videos ?? []));
}

/**
 * The same measure over an arbitrary set of videos.
 *
 * Exists so a member's report can grade the record of THEIR OWN work — the videos they are
 * credited on — using the identical rules as the team sheet. A per-person completeness
 * figure computed a second way would be the first thing anyone disputed.
 */
export function videoCompleteness(videos: MetricVideo[]): TrackerCompleteness {
    let withEditor = 0, withDuration = 0, withDeliveryDate = 0;

    for (const video of videos) {
        if (video.main_editor_id) withEditor++;
        // Both columns, because a 45-second clip has no whole minutes and would otherwise
        // read as having no duration recorded at all.
        if (video.duration_minutes || video.duration_seconds) withDuration++;
        if (video.delivered_at) withDeliveryDate++;
    }

    // `videos.due_date` is deliberately not counted. It is an OVERRIDE of the project's
    // deadline (§11), not a field anyone is expected to fill, so an empty one is the record
    // being correct rather than incomplete.
    return { videos: videos.length, withEditor, withDuration, withDeliveryDate };
}

// ---------------------------------------------------------------------------
// Satisfaction (project-level — the form is submitted once per finished project)
// ---------------------------------------------------------------------------

export interface SatisfactionCategory {
    label: string;
    /** Mean of the ratings given. Null when nobody rated it — never a zero score. */
    score: number | null;
}

export interface SatisfactionSummary {
    /** Forms submitted, i.e. projects rated. */
    responses: number;
    /** Projects that could have been rated, so `responses` has a denominator. */
    projects: number;
    /** Null when nothing has been rated — never rendered as a zero score. */
    finalProduct: number | null;
    /** "I would recommend this service to my colleagues." */
    recommendation: number | null;
    /**
     * Mean of the category means, weighting each category equally.
     *
     * Not a mean over every individual rating: that would silently weight whichever
     * category lecturers happen to fill in most often.
     */
    overall: number | null;
    /** Lecturers who answered "yes" to the needs-improvement question. */
    flaggedImprovement: number;
    categories: SatisfactionCategory[];
}

export function satisfaction(projects: MetricProject[]): SatisfactionSummary {
    const rated = projects
        .map(project => ({ project, feedback: firstFeedback(project) }))
        .filter((r): r is { project: MetricProject; feedback: FeedbackRow } =>
            Boolean(r.feedback?.submitted_at));

    const summarise = (
        label: string,
        pick: (f: FeedbackRow) => number | null | undefined,
    ): SatisfactionCategory => {
        // `> 0` filters out both nulls and the zeroes an unanswered question can store,
        // which would otherwise drag a mean down as though the lecturer had scored it.
        const values = rated
            .map(r => pick(r.feedback))
            .filter((v): v is number => typeof v === 'number' && v > 0);

        return {
            label,
            score: values.length > 0 ? values.reduce((a, b) => a + b, 0) / values.length : null,
        };
    };

    const categories = [
        summarise('Pre-production', f => f.rating_pre_production),
        summarise('Communication', f => f.rating_communication),
        summarise('Quality', f => f.rating_quality),
        summarise('Timeliness', f => f.rating_timeliness),
        summarise('Final product', f => f.rating_final_product),
        summarise('Would recommend', f => f.rating_recommendation),
    ];

    const scored = categories.map(c => c.score).filter((s): s is number => s != null);
    const find = (label: string) => categories.find(c => c.label === label)?.score ?? null;

    return {
        responses: rated.length,
        projects: projects.length,
        finalProduct: find('Final product'),
        recommendation: find('Would recommend'),
        overall: scored.length > 0 ? scored.reduce((a, b) => a + b, 0) / scored.length : null,
        flaggedImprovement: rated.filter(r => r.feedback.needs_improvement).length,
        categories,
    };
}

export interface FeedbackCommentEntry {
    projectId: number;
    courseName: string;
    lecturerName: string | null;
    facultyName: string | null;
    termName: string | null;
    submittedAt: string;
    overallScore: number | null;
    ratings: {
        preProduction: number | null;
        communication: number | null;
        quality: number | null;
        timeliness: number | null;
        finalProduct: number | null;
        recommendation: number | null;
    };
    needsImprovement: boolean;
    improvementAspects: string | null;
    overallComments: string | null;
}

/**
 * Normalizes free-text lecturer feedback, stripping empty or placeholder values
 * like `-`, `—`, `n/a`, or `none` so blank submissions don't clutter qualitative views.
 */
export function cleanFeedbackText(raw?: string | null): string | null {
    if (!raw) return null;
    const trimmed = raw.replace(/\u00a0/g, ' ').trim();
    if (!trimmed) return null;
    if (/^[-–—.]+$/.test(trimmed)) return null;
    if (/^(n\/?a|none|tidak ada|ga ada|gak ada|-)$/i.test(trimmed)) return null;
    return trimmed;
}

/**
 * Collects unique project-level feedback submissions with their qualitative notes and
 * per-category scores, sorted newest-first. Deduplicates identical text across
 * `improvement_aspects` and `overall_experience_comments`.
 */
export function collectFeedbackComments(projects: MetricProject[]): FeedbackCommentEntry[] {
    const seen = new Set<number>();
    const entries: FeedbackCommentEntry[] = [];

    for (const project of projects) {
        if (seen.has(project.id)) continue;
        const fb = firstFeedback(project);
        if (!fb?.submitted_at) continue;
        seen.add(project.id);

        const pos = (v?: number | null) => (typeof v === 'number' && v > 0 ? v : null);
        const preProduction = pos(fb.rating_pre_production);
        const communication = pos(fb.rating_communication);
        const quality = pos(fb.rating_quality);
        const timeliness = pos(fb.rating_timeliness);
        const finalProduct = pos(fb.rating_final_product);
        const recommendation = pos(fb.rating_recommendation);

        const coreScores = [preProduction, communication, quality, timeliness, finalProduct].filter(
            (v): v is number => v != null,
        );
        const overallScore =
            coreScores.length > 0
                ? coreScores.reduce((a, b) => a + b, 0) / coreScores.length
                : null;

        const improvementAspects = cleanFeedbackText(fb.improvement_aspects);
        let overallComments = cleanFeedbackText(fb.overall_experience_comments);
        if (
            improvementAspects &&
            overallComments &&
            improvementAspects.toLowerCase() === overallComments.toLowerCase()
        ) {
            // Some lecturers copy-paste the exact same sentence into both text boxes.
            overallComments = null;
        }

        entries.push({
            projectId: project.id,
            courseName: project.course_name?.trim() || `Project #${project.id}`,
            lecturerName: project.lecturers?.name?.trim() || project.requester_name?.trim() || null,
            facultyName: project.faculties?.short_name?.trim() || project.faculties?.name?.trim() || null,
            termName: project.terms?.name?.trim() || null,
            submittedAt: fb.submitted_at,
            overallScore,
            ratings: {
                preProduction,
                communication,
                quality,
                timeliness,
                finalProduct,
                recommendation,
            },
            needsImprovement: Boolean(fb.needs_improvement),
            improvementAspects,
            overallComments,
        });
    }

    return entries.sort((a, b) => b.submittedAt.localeCompare(a.submittedAt));
}

// ---------------------------------------------------------------------------
// Project categories (all work, including 0-video projects like Graphic Design)
// ---------------------------------------------------------------------------

export interface CategorySummaryRow {
    category: ProjectCategory;
    projects: number;
    completedProjects: number;
    ongoingProjects: number;
    videosCompleted: number;
    videosInProduction: number;
    minutesCompleted: number;
    deliverablesCompleted: number;
    deliverablesTotal: number;
    items: MetricProject[];
}

const CATEGORY_ORDER = new Map<ProjectCategory, number>(
    PROJECT_CATEGORY_VALUES.map((cat, idx) => [cat, idx]),
);

/**
 * Break a list of projects down by `project_category` in canonical order
 * (`Course Video` first, followed by `Video Chapel`, `Podcast`, `Workshop`,
 * `Event Documentation`, `Graphic Design`, `Social Media`, `Other DCS Projects`).
 */
export function projectsByCategory(projects: MetricProject[]): CategorySummaryRow[] {
    const map = new Map<ProjectCategory, CategorySummaryRow>();

    for (const project of projects) {
        const category = normalizeCategory(project.project_category);
        const row = map.get(category) ?? {
            category,
            projects: 0,
            completedProjects: 0,
            ongoingProjects: 0,
            videosCompleted: 0,
            videosInProduction: 0,
            minutesCompleted: 0,
            deliverablesCompleted: 0,
            deliverablesTotal: 0,
            items: [],
        };
        row.projects++;
        row.items.push(project);
        if (isProjectCompleted(project)) row.completedProjects++;
        else if (isProjectOngoing(project)) row.ongoingProjects++;

        for (const video of project.videos ?? []) {
            if (isVideoCompleted(video)) {
                row.videosCompleted++;
                row.minutesCompleted += runtimeMinutes(video);
            } else if (isVideoInProduction(video, project)) {
                row.videosInProduction++;
            }
        }

        for (const deliv of project.project_deliverables ?? []) {
            row.deliverablesTotal++;
            if (deliv.status === 'Done') row.deliverablesCompleted++;
        }

        map.set(category, row);
    }

    for (const row of map.values()) {
        row.items.sort(
            (a, b) =>
                Number(isProjectCompleted(b)) - Number(isProjectCompleted(a)) ||
                (a.course_name ?? '').localeCompare(b.course_name ?? ''),
        );
    }

    return [...map.values()].sort(
        (a, b) =>
            (CATEGORY_ORDER.get(a.category) ?? 99) - (CATEGORY_ORDER.get(b.category) ?? 99),
    );
}

