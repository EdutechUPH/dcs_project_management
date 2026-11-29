// src/app/reports/MemberReport.tsx
//
// One member's work report, organized into clean A4 sheets with explicit page breaks
// so primary output, supporting roles, and quality/feedback never collide into one
// overcrowded scrolling wall.
//
// Charts come from ./parts as plain CSS, not a chart library. Recharts renders through a
// ResponsiveContainer that measures the viewport, which has no meaning on paper and prints
// unpredictably; bars built from divs measure themselves against the page.
'use client';

import {
    collectFeedbackComments,
    deliverableCredit,
    editorCredit,
    isProjectCompleted,
    isProjectOngoing,
    projectRoleCredit,
    satisfaction,
    summariseRevisions,
    videoCompleteness,
    type MetricProject,
    type MetricVideo,
    type RevisionLogSample,
} from '@/lib/reports/metrics';
import {
    PROJECT_CATEGORY_VALUES,
    getCategoryConfig,
    normalizeCategory,
    type ProjectCategory,
} from '@/lib/project-categories';
import { roleTheme } from '@/lib/roles';
import { formatMinutes } from '@/components/insight/tokens';
import type { EditorPeerReviewSummary } from '@/lib/peer-review';
import {
    DEFAULT_REPORT_SECTIONS,
    REPORT_PROJECT_ROLES,
    type ReportSectionVisibility,
} from './report-sections';
import {
    CoverageRow,
    FacultySplit,
    Figure,
    Footer,
    Masthead,
    MetricRateCard,
    ProjectBars,
    Rating,
    SectionRule,
    SectionTitle,
    ShareRow,
    buildFacultyColours,
    facultySplit,
} from './parts';

export type ReportMember = {
    id: string;
    full_name: string;
    role: string | null;
    projectRoles: string[];
};

/**
 * Totals across everyone, so a member can be placed against the team.
 *
 * `editors` is carried alongside the figures because a percentage is unreadable without
 * it: with four editors an even split is 25%, so 17% reads as far worse than it is to
 * anyone who assumes a half-and-half baseline.
 */
export type TeamTotals = { completedVideos: number; minutes: number; editors: number };

type Props = {
    member: ReportMember;
    projects: MetricProject[];
    termNames: string[];
    scope?: 'activity' | 'term';
    periodLabel?: string | null;
    generatedAt: string;
    team: TeamTotals;
    /** Anonymized closed-cycle peer review summary (Admin sees all editors; editors see only their own). */
    peerReviewSummary?: EditorPeerReviewSummary | null;
    revisionLogs?: RevisionLogSample[];
    sections?: ReportSectionVisibility;
};

/**
 * The project-assignment roles that get their own section.
 *
 * `Main Editor / Videographer` is deliberately absent. It is a real row in
 * `project_assignments`, but it only seeds the default editor on each video — the credit
 * itself is per-video and already reported above (AI_README §8). Listing it here would
 * count the same work twice on one page, and would credit an editor for videos a per-video
 * override moved to somebody else.
 */
const PROJECT_ROLES = REPORT_PROJECT_ROLES;

const ROLE_RATINGS: Record<string, string[]> = {
    'Instructional Designer': ['Pre-production', 'Communication', 'Final product'],
    'Sound Engineer': ['Quality', 'Timeliness', 'Final product'],
    'Assistant Editor': ['Quality', 'Final product'],
    'Assistant Videographer': ['Quality', 'Final product'],
};

const SHEET_CLASS =
    'report-page flex flex-col p-[13mm] text-[10pt] text-gray-900 shadow-lg print:shadow-none';

const CATEGORY_ORDER = new Map<ProjectCategory, number>(
    PROJECT_CATEGORY_VALUES.map((cat, idx) => [cat, idx]),
);

function sortProjectsByCategory(projects: MetricProject[]): MetricProject[] {
    return [...projects].sort(
        (a, b) =>
            (CATEGORY_ORDER.get(normalizeCategory(a.project_category)) ?? 99) -
                (CATEGORY_ORDER.get(normalizeCategory(b.project_category)) ?? 99) ||
            Number(isProjectCompleted(b)) - Number(isProjectCompleted(a)) ||
            (a.course_name ?? '').localeCompare(b.course_name ?? ''),
    );
}

/** Group an editor's project bars in canonical category order (Course Video first, then others). */
function groupEditorProjectsByCategory(
    rows: {
        project: MetricProject;
        completed: number;
        inProduction: number;
        total: number;
    }[],
) {
    const map = new Map<
        ProjectCategory,
        {
            category: ProjectCategory;
            completed: number;
            rows: typeof rows;
        }
    >();
    for (const row of rows) {
        const cat = normalizeCategory(row.project.project_category);
        const bucket = map.get(cat) ?? { category: cat, completed: 0, rows: [] };
        bucket.completed += row.completed;
        bucket.rows.push(row);
        map.set(cat, bucket);
    }
    return [...map.values()].sort(
        (a, b) => (CATEGORY_ORDER.get(a.category) ?? 99) - (CATEGORY_ORDER.get(b.category) ?? 99),
    );
}

export default function MemberReport({
    member,
    projects,
    termNames,
    scope = 'term',
    periodLabel = null,
    generatedAt,
    team,
    peerReviewSummary = null,
    revisionLogs = [],
    sections = DEFAULT_REPORT_SECTIONS,
}: Props) {
    const editor = editorCredit(projects, member.id);
    const isEditor = editor.completedVideos > 0 || editor.videosInProduction > 0;
    const deliverables = deliverableCredit(projects, member.id);
    const hasDeliverables = deliverables.total > 0;

    const roleSections = PROJECT_ROLES
        .filter(role => member.projectRoles.includes(role))
        .map(role => ({ role, credit: projectRoleCredit(projects, member.id, role) }))
        .filter(section => section.credit.projects.length > 0);

    const theme = roleTheme(member.role);
    const nothingToReport = !isEditor && !hasDeliverables && roleSections.length === 0;

    const avgLength = editor.completedVideos > 0
        ? editor.minutesCompleted / editor.completedVideos
        : 0;
    const shareOfVideos = team.completedVideos > 0
        ? (editor.completedVideos / team.completedVideos) * 100
        : 0;
    const shareOfMinutes = team.minutes > 0
        ? (editor.minutesCompleted / team.minutes) * 100
        : 0;

    // One faculty→colour map for the WHOLE packet so faculty swatches stay consistent across sheets.
    const facultyColour = buildFacultyColours([
        ...editor.projects.map(r => r.project),
        ...roleSections.flatMap(s => s.credit.projects.map(r => r.project)),
    ]);

    const editorFaculties = facultySplit(
        editor.projects.map(r => ({ project: r.project, videos: r.credited })),
        facultyColour,
    );

    const ownVideos: MetricVideo[] = isEditor
        ? projects.flatMap(p => (p.videos ?? []).filter(v => v.main_editor_id === member.id))
        : [...new Map(
            roleSections
                .flatMap(s => s.credit.projects.map(r => r.project))
                .map(p => [p.id, p]),
        ).values()].flatMap(p => p.videos ?? []);

    const record = videoCompleteness(ownVideos);
    const editorRevisionQuality = isEditor ? summariseRevisions(ownVideos, revisionLogs) : null;

    const memberProjectsMap = new Map<number, MetricProject>();
    for (const r of editor.projects) memberProjectsMap.set(r.project.id, r.project);
    for (const r of deliverables.projects) memberProjectsMap.set(r.project.id, r.project);
    for (const s of roleSections) {
        for (const r of s.credit.projects) memberProjectsMap.set(r.project.id, r.project);
    }
    const memberLecturerNotes = collectFeedbackComments([...memberProjectsMap.values()]).filter(
        e => Boolean(e.improvementAspects || e.overallComments || e.needsImprovement),
    );

    // Explicit multi-sheet pagination so each sheet has a single clear theme and prints cleanly.
    const hasSupportingSheet = isEditor && (hasDeliverables || roleSections.length > 0);
    const showPeerReview = sections.peerReview && Boolean(peerReviewSummary);
    const showLecturerNotes = sections.lecturerComments && memberLecturerNotes.length > 0;
    const showCompleteness = sections.completeness && record.videos > 0;
    const hasQualitySheet = !nothingToReport && (showPeerReview || showLecturerNotes || showCompleteness);

    const sheetLabels: string[] = [
        isEditor ? 'Editing & delivery' : 'Contributions',
        ...(hasSupportingSheet ? ['Supporting roles & deliverables'] : []),
        ...(hasQualitySheet ? ['Quality, feedback & record-keeping'] : []),
    ];

    const footerLine = (sheetIndex: number, note?: string) => {
        const prefix =
            sheetLabels.length > 1
                ? `Sheet ${sheetIndex + 1} of ${sheetLabels.length} · ${sheetLabels[sheetIndex]}`
                : sheetLabels[0];
        return note ? `${prefix} — ${note}` : prefix;
    };

    let nextSheetIdx = 1;
    const supportingSheetIdx = hasSupportingSheet ? nextSheetIdx++ : -1;
    const qualitySheetIdx = hasQualitySheet ? nextSheetIdx++ : -1;

    return (
        <>
            {/* ============================ SHEET 1: PRIMARY OUTPUT ============================ */}
            <article className={SHEET_CLASS}>
                <Masthead
                    kicker={scope === 'activity' ? 'Work report · Activity period' : 'Work report'}
                    title={member.full_name}
                    chip={member.role ?? 'No role assigned'}
                    chipClass={theme.headingClass}
                    terms={termNames}
                    periodLabel={periodLabel}
                    generatedAt={generatedAt}
                />

                {nothingToReport ? (
                    <p className="report-block mt-6 rounded border border-dashed border-gray-300 p-6 text-center text-gray-500">
                        No work recorded in {scope === 'activity' ? 'this activity period' : termNames.length === 1 ? 'this term' : 'these terms'}.
                    </p>
                ) : (
                    <div className="mt-6 flex-1 space-y-6">
                        {isEditor ? (
                            <>
                                <SectionRule>Editing</SectionRule>

                                <section className="report-block space-y-2">
                                    <div className="grid grid-cols-5 gap-2.5">
                                        <Figure
                                            value={String(editor.completedVideos)}
                                            label={
                                                editor.aiCompletedVideos > 0
                                                    ? `videos completed (${editor.studioCompletedVideos} studio · ${editor.aiCompletedVideos} AI)`
                                                    : 'videos completed'
                                            }
                                            lead
                                        />
                                        <Figure value={formatMinutes(editor.minutesCompleted)} label="runtime" lead />
                                        <Figure value={`${avgLength.toFixed(1)}m`} label="avg per video" />
                                        <Figure value={String(editor.videosInProduction)} label="in production" />
                                        <Figure value={String(editor.projects.length)} label="projects" />
                                    </div>
                                    {editor.deliveredAwaitingApproval > 0 && (
                                        <p className="rounded border border-blue-200/80 bg-blue-50/60 px-3 py-1.5 text-[8pt] font-semibold text-blue-900">
                                            +{editor.deliveredAwaitingApproval}{' '}
                                            {editor.deliveredAwaitingApproval === 1 ? 'video' : 'videos'}
                                            {editor.deliveredAwaitingApprovalMinutes > 0
                                                ? ` (${formatMinutes(editor.deliveredAwaitingApprovalMinutes)})`
                                                : ''}{' '}
                                            delivered, awaiting lecturer approval
                                        </p>
                                    )}
                                </section>

                                {/* Prominent Delivery & First-Pass KPI pair */}
                                <div
                                    className={`report-block grid gap-3 ${
                                        editorRevisionQuality && editorRevisionQuality.completedVideos > 0
                                            ? 'grid-cols-2'
                                            : 'grid-cols-1'
                                    }`}
                                >
                                    <OnTime punctuality={editor.punctuality} />

                                    {editorRevisionQuality && editorRevisionQuality.completedVideos > 0 && (
                                        <MetricRateCard
                                            title="First-pass approval"
                                            rate={editorRevisionQuality.firstPassRate}
                                            breakdown={
                                                <>
                                                    <strong className="font-semibold text-gray-800">
                                                        {editorRevisionQuality.firstPassCompleted} of{' '}
                                                        {editorRevisionQuality.completedVideos}
                                                    </strong>{' '}
                                                    approved on first pass
                                                    {(editorRevisionQuality.externalRounds > 0 ||
                                                        editorRevisionQuality.internalRounds > 0) && (
                                                        <>
                                                            {' · '}
                                                            {editorRevisionQuality.externalRounds} lecturer{' '}
                                                            {editorRevisionQuality.externalRounds === 1
                                                                ? 'revision'
                                                                : 'revisions'}
                                                            {editorRevisionQuality.internalRounds > 0 &&
                                                                `, +${editorRevisionQuality.internalRounds} internal ID QC`}
                                                        </>
                                                    )}
                                                </>
                                            }
                                        />
                                    )}
                                </div>

                                {team.completedVideos > 0 && (
                                    <section className="report-block rounded border border-gray-200 px-4 py-3">
                                        <SectionTitle>Share of team editing</SectionTitle>
                                        <div className="mt-2.5 space-y-2">
                                            <ShareRow label="Videos" value={shareOfVideos} />
                                            <ShareRow label="Runtime" value={shareOfMinutes} />
                                        </div>
                                        <p className="mt-2 text-[7.5pt] text-gray-500 tabular-nums">
                                            Of {team.completedVideos} videos &amp; {formatMinutes(team.minutes)} across{' '}
                                            {team.editors} editors (even split: {(100 / team.editors).toFixed(0)}%)
                                        </p>
                                    </section>
                                )}

                                {editorFaculties.length > 0 && (
                                    <section className="report-block">
                                        <SectionTitle>Faculties</SectionTitle>
                                        <FacultySplit split={editorFaculties} />
                                    </section>
                                )}

                                <section>
                                    {(() => {
                                        const barRows = editor.projects.map(r => ({
                                            project: r.project,
                                            completed: r.completed,
                                            inProduction: r.inProduction,
                                            total: r.credited,
                                        }));
                                        const grouped = groupEditorProjectsByCategory(barRows);
                                        if (grouped.length <= 1) {
                                            return (
                                                <>
                                                    <SectionTitle keepWithNext>Videos per project</SectionTitle>
                                                    <ProjectBars
                                                        showTermTag={scope === 'activity'}
                                                        rows={barRows}
                                                    />
                                                </>
                                            );
                                        }
                                        return (
                                            <>
                                                <div className="report-keep-with-next flex items-baseline justify-between gap-3">
                                                    <SectionTitle keepWithNext>Videos per project</SectionTitle>
                                                    <span className="text-[7.5pt] tabular-nums text-gray-500">
                                                        {grouped.length} categories
                                                    </span>
                                                </div>
                                                {/* Proportional category mix bar */}
                                                <div className="mt-2 flex h-2 w-full gap-0.5 overflow-hidden rounded-full bg-gray-100">
                                                    {grouped.map(group => {
                                                        const cfg = getCategoryConfig(group.category);
                                                        return (
                                                            <div
                                                                key={group.category}
                                                                className={cfg.dotClass}
                                                                style={{
                                                                    width: `${(Math.max(1, group.completed) / Math.max(1, editor.completedVideos || grouped.length)) * 100}%`,
                                                                }}
                                                                title={`${group.category}: ${group.completed}`}
                                                            />
                                                        );
                                                    })}
                                                </div>
                                                <div className="mt-1.5 flex flex-wrap gap-x-3.5 gap-y-1 text-[7.5pt] text-gray-600">
                                                    {grouped.map(group => {
                                                        const cfg = getCategoryConfig(group.category);
                                                        return (
                                                            <span key={group.category} className="inline-flex items-center gap-1.5 tabular-nums">
                                                                <span aria-hidden className={`h-2 w-2 rounded-[2px] ${cfg.dotClass}`} />
                                                                <span>{cfg.shortLabel}</span>
                                                                <strong className="font-semibold text-gray-900">{group.completed}</strong>
                                                            </span>
                                                        );
                                                    })}
                                                </div>
                                                <div className="mt-3.5 space-y-4">
                                                    {grouped.map(group => {
                                                        const cfg = getCategoryConfig(group.category);
                                                        return (
                                                            <div key={group.category}>
                                                                <div className="report-keep-with-next flex items-baseline justify-between border-b border-gray-200 pb-1">
                                                                    <span className="inline-flex items-center gap-1.5 text-[8pt] font-bold uppercase tracking-[0.08em] text-gray-800">
                                                                        <span
                                                                            aria-hidden
                                                                            className={`h-2 w-2 rounded-full ${cfg.dotClass}`}
                                                                        />
                                                                        {group.category}
                                                                    </span>
                                                                    <span className="text-[7.5pt] tabular-nums text-gray-500">
                                                                        {group.rows.length}{' '}
                                                                        {group.rows.length === 1 ? 'project' : 'projects'} ·{' '}
                                                                        {group.completed} completed
                                                                    </span>
                                                                </div>
                                                                <ProjectBars
                                                                    showTermTag={scope === 'activity'}
                                                                    rows={group.rows}
                                                                />
                                                            </div>
                                                        );
                                                    })}
                                                </div>
                                            </>
                                        );
                                    })()}
                                </section>
                            </>
                        ) : (
                            /* Non-editor primary sheet: Deliverables and/or full Project Role sections */
                            <>
                                {hasDeliverables && (
                                    <DeliverablesBlock deliverables={deliverables} />
                                )}

                                {roleSections.length > 0 && (
                                    <>
                                        <SectionRule>Credited on projects</SectionRule>
                                        <div className="space-y-5">
                                            {roleSections.map(({ role, credit }) => (
                                                <RoleSection
                                                    key={role}
                                                    role={role}
                                                    credit={credit}
                                                    termProjectCount={projects.length}
                                                    facultyColour={facultyColour}
                                                />
                                            ))}
                                        </div>
                                    </>
                                )}
                            </>
                        )}
                    </div>
                )}

                <Footer>{footerLine(0)}</Footer>
            </article>

            {/* ============================ SHEET 2: SUPPORTING ROLES & DELIVERABLES ============================ */}
            {hasSupportingSheet && (
                <article className={SHEET_CLASS}>
                    <Masthead
                        kicker="Work report · Supporting roles"
                        title={member.full_name}
                        chip={member.role ?? 'No role assigned'}
                        chipClass={theme.headingClass}
                        terms={termNames}
                        periodLabel={periodLabel}
                        generatedAt={generatedAt}
                    />

                    <div className="mt-6 flex-1 space-y-6">
                        {hasDeliverables && <DeliverablesBlock deliverables={deliverables} />}

                        {roleSections.length > 0 && (
                            <>
                                <SectionRule>Also credited on projects</SectionRule>

                                <div className="space-y-4">
                                    {roleSections.map(({ role, credit }) => (
                                        <CompactRoleCard
                                            key={role}
                                            role={role}
                                            credit={credit}
                                            termProjectCount={projects.length}
                                            showTermTag={scope === 'activity'}
                                        />
                                    ))}
                                </div>
                            </>
                        )}
                    </div>

                    <Footer>{footerLine(supportingSheetIdx)}</Footer>
                </article>
            )}

            {/* ============================ SHEET 3: QUALITY, FEEDBACK & RECORD-KEEPING ============================ */}
            {hasQualitySheet && (
                <article className={SHEET_CLASS}>
                    <Masthead
                        kicker="Work report · Quality & feedback"
                        title={member.full_name}
                        chip={member.role ?? 'No role assigned'}
                        chipClass={theme.headingClass}
                        terms={termNames}
                        periodLabel={periodLabel}
                        generatedAt={generatedAt}
                    />

                    <div className="mt-6 flex-1 space-y-6">
                        {showPeerReview && peerReviewSummary && (
                            <>
                                <SectionRule>Peer quality review</SectionRule>
                                <PeerReviewSection summary={peerReviewSummary} />
                            </>
                        )}

                        {showLecturerNotes && (
                            <>
                                <SectionRule>Lecturer notes on these projects</SectionRule>
                                <section>
                                    <ul className="space-y-2.5">
                                        {memberLecturerNotes.map(entry => (
                                            <li
                                                key={entry.projectId}
                                                className={`report-row rounded border px-3.5 py-2.5 text-[8pt] ${
                                                    entry.needsImprovement
                                                        ? 'border-amber-200 bg-amber-50/30'
                                                        : 'border-gray-200 bg-white'
                                                }`}
                                            >
                                                <div className="flex items-baseline justify-between gap-3">
                                                    <div className="min-w-0">
                                                        <span className="font-semibold text-gray-900">
                                                            {entry.courseName}
                                                        </span>
                                                        {entry.lecturerName && (
                                                            <span className="ml-1.5 text-[7.5pt] text-gray-500">
                                                                · {entry.lecturerName}
                                                            </span>
                                                        )}
                                                    </div>
                                                    {entry.overallScore != null && (
                                                        <span className="shrink-0 font-semibold tabular-nums text-gray-800">
                                                            {entry.overallScore.toFixed(1)}/5
                                                        </span>
                                                    )}
                                                </div>
                                                {entry.improvementAspects && (
                                                    <p className="mt-1 border-l-2 border-amber-400 pl-2 text-[7.5pt] leading-snug text-gray-700">
                                                        <span className="font-semibold text-amber-800">To improve: </span>
                                                        {entry.improvementAspects}
                                                    </p>
                                                )}
                                                {entry.overallComments && (
                                                    <p className="mt-1 border-l-2 border-gray-300 pl-2 text-[7.5pt] italic leading-snug text-gray-700">
                                                        &ldquo;{entry.overallComments}&rdquo;
                                                    </p>
                                                )}
                                            </li>
                                        ))}
                                    </ul>
                                </section>
                            </>
                        )}

                        {showCompleteness && (
                            <>
                                <SectionRule>Data completion</SectionRule>

                                <section>
                                    <ul className="space-y-2.5">
                                        <CoverageRow
                                            label="Videos with a duration recorded"
                                            have={record.withDuration}
                                            total={record.videos}
                                        />
                                        <CoverageRow
                                            label="Videos with a delivery date"
                                            have={record.withDeliveryDate}
                                            total={record.videos}
                                        />
                                        {!isEditor && (
                                            <CoverageRow
                                                label="Videos with an editor recorded"
                                                have={record.withEditor}
                                                total={record.videos}
                                            />
                                        )}
                                    </ul>
                                </section>
                            </>
                        )}
                    </div>

                    <Footer>{footerLine(qualitySheetIdx)}</Footer>
                </article>
            )}
        </>
    );
}

/** Shared Non-video deliverables section (used on Sheet 1 for Designers, Sheet 2 for Editors). */
function DeliverablesBlock({
    deliverables,
}: {
    deliverables: ReturnType<typeof deliverableCredit>;
}) {
    return (
        <>
            <SectionRule>Non-video deliverables</SectionRule>

            <section className="report-block grid grid-cols-4 gap-2.5">
                <Figure value={String(deliverables.completed)} label="deliverables done" lead />
                <Figure value={String(deliverables.inReview)} label="in review" />
                <Figure value={String(deliverables.inProgress)} label="in progress" />
                <Figure value={String(deliverables.projects.length)} label="projects" />
            </section>

            <section className="report-block">
                <SectionTitle>By deliverable type</SectionTitle>
                <ul className="mt-2.5 grid grid-cols-2 gap-2 text-[8.5pt]">
                    {deliverables.byType.map(row => (
                        <li
                            key={row.type}
                            className="flex items-baseline justify-between rounded border border-gray-200 px-3 py-1.5"
                        >
                            <span className="truncate font-medium text-gray-800">{row.type}</span>
                            <span className="ml-2 shrink-0 tabular-nums text-gray-600">
                                {row.completed}/{row.total} done
                            </span>
                        </li>
                    ))}
                </ul>
            </section>
        </>
    );
}

/**
 * Compact bordered card for secondary supporting roles held by an editor.
 * Keeps every single figure (completed, runtime, in production, faculties, project bars,
 * lecturer ratings) without repeating four oversized KPI boxes per minor role.
 */
function CompactRoleCard({
    role,
    credit,
    termProjectCount,
    showTermTag,
}: {
    role: string;
    credit: ReturnType<typeof projectRoleCredit>;
    termProjectCount: number;
    showTermTag: boolean;
}) {
    const projectsOnRole = credit.projects.map(r => r.project);
    const coverage = termProjectCount > 0 ? (credit.projects.length / termProjectCount) * 100 : 0;
    const hasVideos = credit.completedVideos > 0 || credit.videosInProduction > 0;
    const scores = satisfaction(projectsOnRole);
    const wanted = ROLE_RATINGS[role] ?? [];
    const shownScores = scores.categories.filter(c => wanted.includes(c.label) && c.score != null);

    return (
        <section className="report-block overflow-hidden rounded border border-gray-200 bg-white">
            {/* Compact Role Header + Inline Metrics Strip */}
            <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 border-b border-gray-200 bg-gray-50/80 px-4 py-2.5">
                <div>
                    <h3 className="text-[10.5pt] font-bold tracking-tight text-gray-900">{role}</h3>
                    <p className="text-[7.5pt] text-gray-500">
                        {credit.projects.length} of {termProjectCount} projects ({coverage.toFixed(0)}%)
                    </p>
                </div>

                {hasVideos ? (
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[8pt] text-gray-600 tabular-nums">
                        <span>
                            <strong className="font-semibold text-gray-900">{credit.completedVideos}</strong>{' '}
                            completed
                        </span>
                        <span className="text-gray-300">·</span>
                        <span>
                            <strong className="font-semibold text-gray-900">
                                {formatMinutes(credit.minutesCompleted)}
                            </strong>{' '}
                            runtime
                        </span>
                        <span className="text-gray-300">·</span>
                        <span>
                            <strong className="font-semibold text-gray-900">
                                {credit.videosInProduction}
                            </strong>{' '}
                            in production
                        </span>
                        <span className="text-gray-300">·</span>
                        <span>
                            <strong className="font-semibold text-gray-900">
                                {credit.faculties.length}
                            </strong>{' '}
                            {credit.faculties.length === 1 ? 'faculty' : 'faculties'}
                        </span>
                    </div>
                ) : (
                    <div className="text-[8pt] text-gray-600 tabular-nums">
                        <strong className="font-semibold text-gray-900">
                            {projectsOnRole.filter(isProjectCompleted).length}
                        </strong>{' '}
                        completed ·{' '}
                        <strong className="font-semibold text-gray-900">
                            {projectsOnRole.filter(isProjectOngoing).length}
                        </strong>{' '}
                        ongoing
                    </div>
                )}
            </div>

            <div className="space-y-3 px-4 py-3">
                {hasVideos ? (
                    <ProjectBars
                        showTermTag={showTermTag}
                        rows={credit.projects.map(r => ({
                            project: r.project,
                            completed: r.completed,
                            inProduction: r.inProduction,
                            total: (r.project.videos ?? []).length,
                        }))}
                    />
                ) : (
                    <ul className="space-y-1.5 text-[8.5pt]">
                        {sortProjectsByCategory(projectsOnRole).map(p => (
                            <li
                                key={p.id}
                                className="report-row flex items-baseline justify-between gap-3 border-b border-gray-100 pb-1 last:border-b-0 last:pb-0"
                            >
                                <span className="truncate font-medium text-gray-900">
                                    {p.course_name ?? `Project #${p.id}`}
                                </span>
                                <span className="shrink-0 text-[7.5pt] text-gray-500">
                                    {normalizeCategory(p.project_category)} ·{' '}
                                    {isProjectCompleted(p) ? 'Completed' : p.status || 'Ongoing'}
                                </span>
                            </li>
                        ))}
                    </ul>
                )}

                {shownScores.length > 0 && (
                    <div className="border-t border-gray-100 pt-2.5">
                        <div className="flex items-baseline justify-between">
                            <span className="text-[7pt] font-bold uppercase tracking-[0.08em] text-gray-400">
                                Lecturer ratings on these projects
                            </span>
                            <span className="text-[7.5pt] text-gray-500">
                                {scores.responses} of {credit.projects.length} rated
                            </span>
                        </div>
                        <div className="mt-2 grid grid-cols-3 gap-3">
                            {shownScores.map(c => (
                                <Rating key={c.label} label={c.label} score={c.score as number} />
                            ))}
                        </div>
                    </div>
                )}
            </div>
        </section>
    );
}

/**
 * Full primary role section (used on Sheet 1 for Sound Engineers, Instructional Designers,
 * and other non-editor contributors where this project role IS their main work).
 */
function RoleSection({
    role,
    credit,
    termProjectCount,
    facultyColour,
}: {
    role: string;
    credit: ReturnType<typeof projectRoleCredit>;
    termProjectCount: number;
    facultyColour: Map<string, string>;
}) {
    const projectsOnRole = credit.projects.map(r => r.project);
    const coverage = termProjectCount > 0
        ? (credit.projects.length / termProjectCount) * 100
        : 0;

    const scores = satisfaction(projectsOnRole);
    const wanted = ROLE_RATINGS[role] ?? [];
    const shownScores = scores.categories.filter(c => wanted.includes(c.label) && c.score != null);

    const split = facultySplit(
        credit.projects.map(r => ({
            project: r.project,
            videos: (r.project.videos ?? []).length,
        })),
        facultyColour,
    );

    const hasVideos = credit.completedVideos > 0 || credit.videosInProduction > 0;
    const completedProjectCount = projectsOnRole.filter(isProjectCompleted).length;
    const ongoingProjectCount = projectsOnRole.filter(isProjectOngoing).length;

    return (
        <section className="space-y-4">
            <div className="report-block">
                <h3 className="text-[11.5pt] font-bold tracking-tight">{role}</h3>
                <p className="mt-0.5 text-[8pt] text-gray-500">
                    On {credit.projects.length} of the {termProjectCount} projects in this period
                    {' — '}{coverage.toFixed(0)}% of the team&rsquo;s work.
                </p>

                {hasVideos ? (
                    <div className="mt-3 grid grid-cols-4 gap-2.5">
                        <Figure value={String(credit.completedVideos)} label="videos completed" lead />
                        <Figure value={formatMinutes(credit.minutesCompleted)} label="runtime" lead />
                        <Figure value={String(credit.videosInProduction)} label="in production" />
                        <Figure value={String(credit.faculties.length)} label="faculties" />
                    </div>
                ) : (
                    <div className="mt-3 grid grid-cols-3 gap-2.5">
                        <Figure value={String(completedProjectCount)} label="projects completed" lead />
                        <Figure value={String(ongoingProjectCount)} label="ongoing projects" />
                        <Figure value={String(credit.projects.length)} label="total projects" />
                    </div>
                )}
            </div>

            <div>
                <SectionTitle keepWithNext>Projects</SectionTitle>
                {hasVideos ? (
                    <ProjectBars
                        rows={credit.projects.map(r => ({
                            project: r.project,
                            completed: r.completed,
                            inProduction: r.inProduction,
                            total: (r.project.videos ?? []).length,
                        }))}
                    />
                ) : (
                    <ul className="mt-2.5 space-y-1.5 text-[8.5pt]">
                        {sortProjectsByCategory(projectsOnRole).map(p => (
                            <li
                                key={p.id}
                                className="report-row flex items-baseline justify-between gap-3 border-b border-gray-100 pb-1"
                            >
                                <span className="truncate font-medium text-gray-900">
                                    {p.course_name ?? `Project #${p.id}`}
                                </span>
                                <span className="shrink-0 text-[7.5pt] text-gray-500">
                                    {normalizeCategory(p.project_category)} ·{' '}
                                    {isProjectCompleted(p) ? 'Completed' : p.status || 'Ongoing'}
                                </span>
                            </li>
                        ))}
                    </ul>
                )}
            </div>

            {split.length > 1 && (
                <div className="report-block">
                    <SectionTitle>Faculties</SectionTitle>
                    <FacultySplit split={split} />
                </div>
            )}

            {shownScores.length > 0 && (
                <div className="report-block rounded border border-gray-200 px-4 py-3">
                    <div className="flex items-baseline justify-between">
                        <SectionTitle>Lecturer ratings on these projects</SectionTitle>
                        <span className="text-[8pt] text-gray-500">
                            {scores.responses} of {credit.projects.length} rated
                        </span>
                    </div>
                    <div className="mt-3 grid grid-cols-3 gap-3">
                        {shownScores.map(c => (
                            <Rating key={c.label} label={c.label} score={c.score as number} />
                        ))}
                    </div>
                </div>
            )}
        </section>
    );
}

function OnTime({ punctuality }: { punctuality: ReturnType<typeof editorCredit>['punctuality'] }) {
    const { rate, onTime, late, notTracked } = punctuality;

    return (
        <MetricRateCard
            title="On-time delivery"
            rate={rate}
            breakdown={
                <>
                    <strong className="font-semibold text-gray-800">{onTime} on time</strong>
                    {' · '}
                    {late} late
                    {notTracked > 0 && ` · ${notTracked} not tracked`}
                </>
            }
            emptyText="Delivery dates tracked from July 2026."
        />
    );
}

/**
 * Blind semesterly peer-review quality summary for an editor.
 * Rendered only from closed cycles via the `get_peer_review_results()` RPC so
 * reviewer identities are never exposed on screen or in print.
 */
function PeerReviewSection({ summary }: { summary: EditorPeerReviewSummary }) {
    const scoredCriteria = summary.criteria.filter((c) => c.score != null);

    return (
        <section className="space-y-2.5">
            <div className="report-block rounded border border-gray-200 px-4 py-3.5">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <SectionTitle>Blind peer ratings</SectionTitle>
                    <span className="text-[8pt] text-gray-600 tabular-nums">
                        {summary.overallScore != null && (
                            <strong className="mr-1.5 text-[9.5pt] font-bold text-gray-900">
                                {summary.overallScore.toFixed(1)} / 5
                            </strong>
                        )}
                        {summary.reviewCount}{' '}
                        {summary.reviewCount === 1 ? 'review' : 'reviews'} across{' '}
                        {summary.uniqueVideoCount}{' '}
                        {summary.uniqueVideoCount === 1 ? 'video' : 'videos'}
                        {summary.cycleNames.length > 0 && ` · ${summary.cycleNames.join(', ')}`}
                    </span>
                </div>

                {scoredCriteria.length > 0 && (
                    <div className="mt-3 grid grid-cols-5 gap-3">
                        {scoredCriteria.map((c) => (
                            <Rating
                                key={c.key}
                                label={c.shortLabel}
                                score={c.score as number}
                            />
                        ))}
                    </div>
                )}

                {summary.videos.length > 0 && (
                    <div className="mt-3.5 border-t border-gray-100 pt-2.5">
                        <p className="text-[7pt] font-bold uppercase tracking-[0.08em] text-gray-400">
                            Sampled videos reviewed
                        </p>
                        <ul className="mt-1.5 space-y-1.5 text-[8pt]">
                            {summary.videos.map((v, idx) => (
                                <li
                                    key={`${v.cycle_id}-${v.video_id}-${idx}`}
                                    className="report-row border-b border-gray-100 pb-1.5 last:border-b-0 last:pb-0"
                                >
                                    <div className="flex items-baseline justify-between gap-3">
                                        <div className="min-w-0">
                                            <span className="font-medium text-gray-900">
                                                {v.video_title}
                                            </span>
                                            <span className="ml-1.5 text-[7.5pt] text-gray-500">
                                                · {v.course_name}
                                            </span>
                                        </div>
                                        <span className="shrink-0 font-semibold text-gray-800 tabular-nums">
                                            {v.overall != null ? `${v.overall.toFixed(1)} / 5` : '—'}
                                        </span>
                                    </div>
                                    {v.notes && (
                                        <p className="mt-0.5 text-[7.5pt] italic leading-snug text-gray-600">
                                            &ldquo;{v.notes}&rdquo;
                                        </p>
                                    )}
                                </li>
                            ))}
                        </ul>
                    </div>
                )}
            </div>
        </section>
    );
}
