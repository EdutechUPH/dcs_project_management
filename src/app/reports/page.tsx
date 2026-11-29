// src/app/reports/page.tsx
//
// Report builder. Supports two transparent scopes:
//   - By Activity Period: credits videos delivered or approved inside the selected date window
//     regardless of parent course term (default for Individual sheets, solving multi-year
//     carry-over work disappearing from KPI meetings).
//   - By Course Term: audits every project assigned to the selected academic terms (default
//     for Team report).
import { redirect } from 'next/navigation';
import { format, parseISO } from 'date-fns';
import { createClient } from '@/lib/supabase/server';
import { academicYearDateBounds, getYearScope } from '@/lib/academic-year';
import { normalizeCategory } from '@/lib/project-categories';
import {
    collectFeedbackComments,
    editorCredit,
    filterProjectsByActivityPeriod,
    type MetricProject,
    type RevisionLogSample,
} from '@/lib/reports/metrics';
import {
    filterPeerReviewResultsForReport,
    summarizePeerReviewsForEditor,
    summarizeTeamPeerReviews,
    type AnonymizedPeerReviewResult,
} from '@/lib/peer-review';
import MemberReport, { type ReportMember, type TeamTotals } from './MemberReport';
import TeamReport from './TeamReport';
import { countMemberSheets, type ReportSectionVisibility } from './report-sections';
import ReportControls from './ReportControls';
import { PageHeader } from '@/components/PageHeader';
import { FilterStatusProvider, StaleBanner, StaleContent } from '@/components/insight/FilterStatus';

export const revalidate = 0;

export default async function ReportsPage({
    searchParams,
}: {
    searchParams: Promise<{ [key: string]: string | undefined }>;
}) {
    const supabase = await createClient();
    const resolved = await searchParams;

    const selectedMemberId = resolved.member ?? null;
    const view: 'team' | 'members' =
        resolved.view === 'members' || selectedMemberId ? 'members' : 'team';

    // Default to Completion Date / Activity Period on BOTH Team and Individual reports so
    // multi-term carry-over work delivered or approved during the selected period is always
    // credited fairly. Either view can switch to Course Term in one click.
    const scope: 'activity' | 'term' = resolved.scope === 'term' ? 'term' : 'activity';

    const hiddenSet = new Set(
        (resolved.hide ?? '')
            .split(',')
            .map(s => s.trim().toLowerCase())
            .filter(Boolean),
    );
    const sections: ReportSectionVisibility = {
        otherProductions: !hiddenSet.has('other'),
        peerReview: !hiddenSet.has('peer'),
        lecturerComments: !hiddenSet.has('comments'),
        completeness: !hiddenSet.has('completeness'),
    };

    const termParam = resolved.terms;
    const explicitTermIds = termParam !== undefined
        ? termParam.split(',').map(Number).filter(n => !Number.isNaN(n))
        : null;

    const PROJECT_SELECT = `
        id, course_name, status, due_date, term_id, faculty_id, project_type, project_category, work_scope, requester_name,
        faculties ( name ), prodi ( name ), lecturers ( name ), terms ( name ),
        videos ( * ),
        project_assignments ( profile_id, role ),
        feedback_submission ( * )
    `;

    const fetchProjectsForTerms = (termIds: number[]) =>
        termIds.length > 0
            ? supabase.from('projects').select(PROJECT_SELECT).in('term_id', termIds)
            : Promise.resolve({ data: [] });

    const [
        { data: { user } },
        { data: profiles },
        yearScope,
        projectsOrNull,
        approvalLogsRes,
        revisionLogsRes,
        deliverablesRes,
        peerReviewsRes,
    ] = await Promise.all([
        supabase.auth.getUser(),
        supabase.from('profiles').select('id, full_name, role').order('full_name'),
        getYearScope(supabase),
        scope === 'activity'
            ? supabase.from('projects').select(PROJECT_SELECT)
            : explicitTermIds !== null
                ? fetchProjectsForTerms(explicitTermIds)
                : Promise.resolve(null),
        scope === 'activity'
            ? supabase
                .from('video_feedback_log')
                .select('video_id, created_at')
                .eq('status_context', 'Approved')
            : Promise.resolve({ data: [] as { video_id: number; created_at: string | null }[] }),
        supabase
            .from('video_feedback_log')
            .select('video_id, author_type, visibility')
            .eq('status_context', 'Revision Requested'),
        supabase
            .from('project_deliverables')
            .select('id, project_id, title, deliverable_type, assignee_id, status, due_date, delivered_at, completed_at'),
        supabase.rpc('get_peer_review_results', {
            p_cycle_id: null,
            p_include_open: false,
        }),
    ]);

    if (!user) redirect('/login');

    const deliverablesByProject = new Map<number, NonNullable<MetricProject['project_deliverables']>>();
    if (!deliverablesRes.error && deliverablesRes.data) {
        for (const d of deliverablesRes.data) {
            const list = deliverablesByProject.get(d.project_id) ?? [];
            list.push(d);
            deliverablesByProject.set(d.project_id, list);
        }
    }

    const terms = [...yearScope.terms].sort((a, b) => a.name.localeCompare(b.name));
    const selectedTermIds = explicitTermIds ?? yearScope.activeTermIds;
    const selectedTerms = terms.filter(t => selectedTermIds.includes(t.id));

    // Resolve Activity Period date window (selected academic year preset OR custom from/to)
    const selectedYear =
        yearScope.years.find(y => y.code === resolved.year) ??
        yearScope.active ??
        yearScope.years[yearScope.years.length - 1] ??
        null;
    const defaultBounds = academicYearDateBounds(selectedYear?.name) ?? {
        from: `${new Date().getFullYear()}-01-01`,
        to: `${new Date().getFullYear()}-12-31`,
    };
    const activityFrom = resolved.from?.trim() || defaultBounds.from;
    const activityTo = resolved.to?.trim() || defaultBounds.to;
    const usingCustomDates = Boolean(resolved.from || resolved.to);

    const { data: rawProjectRows } =
        projectsOrNull ?? (await fetchProjectsForTerms(selectedTermIds));
    const rawProjects = ((rawProjectRows ?? []) as unknown as MetricProject[]).map(p => ({
        ...p,
        project_deliverables: deliverablesByProject.get(p.id) ?? [],
    }));

    let projects: MetricProject[] = rawProjects;
    let periodLabel: string | null = null;

    if (scope === 'activity') {
        const approvedAtByVideo = new Map<number, number>();
        for (const row of approvalLogsRes.data ?? []) {
            if (!row.created_at) continue;
            const ts = parseISO(row.created_at).getTime();
            const cur = approvedAtByVideo.get(row.video_id);
            if (cur == null || ts > cur) approvedAtByVideo.set(row.video_id, ts);
        }

        // Include live in-production videos only when the window covers today
        const nowMs = Date.now();
        const fromMs = parseISO(activityFrom).getTime();
        const toMs = parseISO(activityTo).getTime() + 86_399_999;
        const includesToday = nowMs >= fromMs && nowMs <= toMs;

        // When viewing an Academic Year preset (not a narrow custom month), include undated
        // legacy Done videos belonging to that year's terms so nothing in-year disappears.
        const fallbackTermIds =
            !usingCustomDates && selectedYear
                ? yearScope.terms
                    .filter(t => t.academic_year_id === selectedYear.id)
                    .map(t => t.id)
                : [];

        projects = filterProjectsByActivityPeriod(rawProjects, {
            from: activityFrom,
            to: activityTo,
            approvedAtByVideo,
            includeActiveQueue: includesToday,
            fallbackTermIds,
        });

        const fmtLabel = (iso: string) => {
            try {
                return format(parseISO(iso), 'dd MMM yyyy');
            } catch {
                return iso;
            }
        };
        periodLabel = `Activity period: ${fmtLabel(activityFrom)} – ${fmtLabel(activityTo)}${
            !usingCustomDates && selectedYear ? ` (${selectedYear.name})` : ''
        } · includes cross-term work`;
    }

    // Everyone with work in scope, by either route: an editor named on a video, or an
    // assignment on a project. Somebody who did nothing in scope gets no sheet rather
    // than an empty one.
    const projectRolesByMember = new Map<string, Set<string>>();
    const editorIds = new Set<string>();
    const deliverableOwnerIds = new Set<string>();
    for (const project of projects) {
        for (const video of project.videos ?? []) {
            if (video.main_editor_id) editorIds.add(video.main_editor_id);
        }
        for (const deliv of project.project_deliverables ?? []) {
            if (deliv.assignee_id) deliverableOwnerIds.add(deliv.assignee_id);
        }
        for (const assignment of project.project_assignments ?? []) {
            const roles = projectRolesByMember.get(assignment.profile_id) ?? new Set<string>();
            roles.add(assignment.role);
            projectRolesByMember.set(assignment.profile_id, roles);
        }
    }

    const involvedIds = new Set([...editorIds, ...deliverableOwnerIds, ...projectRolesByMember.keys()]);

    const members: ReportMember[] = (profiles ?? [])
        .filter(p => involvedIds.has(p.id))
        .map(p => ({
            id: p.id,
            full_name: p.full_name ?? 'Unnamed',
            role: p.role,
            projectRoles: [...(projectRolesByMember.get(p.id) ?? [])],
        }));

    const shown = selectedMemberId
        ? members.filter(m => m.id === selectedMemberId)
        : members;

    const team: TeamTotals = [...editorIds].reduce<TeamTotals>((acc, id) => {
        const credit = editorCredit(projects, id);
        return {
            ...acc,
            completedVideos: acc.completedVideos + credit.completedVideos,
            minutes: acc.minutes + credit.minutesCompleted,
        };
    }, { completedVideos: 0, minutes: 0, editors: editorIds.size });

    const generatedAt = new Date().toLocaleDateString('en-GB', {
        day: '2-digit', month: 'long', year: 'numeric',
    });
    const termNames = selectedTerms.map(t => t.name);

    const revisionLogs: RevisionLogSample[] =
        !revisionLogsRes.error && Array.isArray(revisionLogsRes.data)
            ? (revisionLogsRes.data as RevisionLogSample[])
            : [];

    const rawPeerReviewRows: AnonymizedPeerReviewResult[] =
        !peerReviewsRes.error && Array.isArray(peerReviewsRes.data)
            ? (peerReviewsRes.data as AnonymizedPeerReviewResult[])
            : [];
    const scopedPeerReviews = filterPeerReviewResultsForReport(rawPeerReviewRows, {
        scope,
        activityFrom,
        activityTo,
        selectedTermIds,
    });
    const isAdmin = (profiles ?? []).some(p => p.id === user.id && p.role === 'Admin');
    const teamPeerReview = isAdmin ? summarizeTeamPeerReviews(scopedPeerReviews) : null;

    const hasTeamOtherProductionsSheet =
        sections.otherProductions &&
        projects.some(p => normalizeCategory(p.project_category) !== 'Course Video');
    const hasTeamFeedbackComments =
        sections.lecturerComments &&
        collectFeedbackComments(projects).some(
            e => Boolean(e.improvementAspects || e.overallComments || e.needsImprovement),
        );
    const sheetCount =
        view === 'team'
            ? projects.length > 0
                ? 3 +
                    (hasTeamOtherProductionsSheet ? 1 : 0) +
                    (sections.completeness ? 1 : 0) +
                    (hasTeamFeedbackComments ? 1 : 0)
                : 0
            : shown.reduce(
                (sum, member) =>
                    sum +
                    countMemberSheets({
                        member,
                        projects,
                        peerReviewSummary: summarizePeerReviewsForEditor(
                            scopedPeerReviews,
                            member.id,
                        ),
                        sections,
                    }),
                0,
            );

    return (
        <FilterStatusProvider>
        <div className="min-h-screen bg-[#edf1f7] print:min-h-0 print:bg-white">
            <StaleBanner top="top-20" />

            <PageHeader
                title="Reports"
                maxWidth="5xl"
            />

            <div className="px-5 pt-5 pb-6 sm:px-8 print:hidden">
                <div className="mx-auto max-w-5xl">
                    <ReportControls
                        view={view}
                        scope={scope}
                        years={yearScope.years}
                        selectedYearCode={selectedYear?.code ?? null}
                        activityFrom={activityFrom}
                        activityTo={activityTo}
                        terms={(terms ?? []).map(t => ({
                            id: t.id,
                            name: t.name,
                            yearName: yearScope.termYearName[t.id] ?? null,
                        }))}
                        selectedTermIds={selectedTermIds}
                        members={members}
                        selectedMemberId={selectedMemberId}
                        sheetCount={sheetCount}
                        sections={sections}
                    />
                </div>
            </div>

            <StaleContent>
                <div className="space-y-8 pb-12 print:space-y-0 print:pb-0">
                    {scope === 'term' && selectedTermIds.length === 0 ? (
                        <Empty>Choose at least one term to build a report.</Empty>
                    ) : view === 'team' ? (
                        projects.length === 0 ? (
                            <Empty>
                                {scope === 'activity'
                                    ? 'No video or project activity recorded in this period.'
                                    : `No projects in ${termNames.length === 1 ? `term ${termNames[0]}` : 'the selected terms'}.`}
                            </Empty>
                        ) : (
                            <TeamReport
                                projects={projects}
                                members={members}
                                termNames={termNames}
                                periodLabel={periodLabel}
                                generatedAt={generatedAt}
                                revisionLogs={revisionLogs}
                                teamPeerReview={teamPeerReview}
                                sections={sections}
                            />
                        )
                    ) : shown.length === 0 ? (
                        <Empty>
                            {scope === 'activity'
                                ? 'Nobody has work recorded in this activity period.'
                                : `Nobody has work recorded in ${termNames.length === 1 ? `term ${termNames[0]}` : 'the selected terms'}.`}
                        </Empty>
                    ) : (
                        shown.map(member => (
                            <MemberReport
                                key={member.id}
                                member={member}
                                projects={projects}
                                termNames={termNames}
                                scope={scope}
                                periodLabel={periodLabel}
                                generatedAt={generatedAt}
                                team={team}
                                peerReviewSummary={summarizePeerReviewsForEditor(
                                    scopedPeerReviews,
                                    member.id,
                                )}
                                revisionLogs={revisionLogs}
                                sections={sections}
                            />
                        ))
                    )}
                </div>
            </StaleContent>
        </div>
        </FilterStatusProvider>
    );
}

function Empty({ children }: { children: React.ReactNode }) {
    return (
        <div className="mx-auto max-w-5xl px-8 print:hidden">
            <p className="rounded-lg border border-dashed border-gray-300 bg-white px-6 py-10 text-center text-sm text-gray-500">
                {children}
            </p>
        </div>
    );
}
