import { createClient } from '@/lib/supabase/server';
import { redirect } from 'next/navigation';
import Link from 'next/link';
import DashboardFilters from './DashboardFilters';
import NeedsAttention, {
  type OverdueItem,
  type ReadyToCloseItem,
  type ReviewGroup,
  type UnassignedItem,
} from './NeedsAttention';
import { type Project } from '@/lib/types';
import { memberOptions } from '@/lib/roles';
import { projectDeadlineState } from '@/lib/dates';
import { DataTable } from './projects/data-table/data-table';
import { columns } from './projects/data-table/columns';
import { DashboardStats } from './DashboardStats';
import { Pagination } from '@/components/Pagination';
import { PageHeader } from '@/components/PageHeader';
import { FilterStatusProvider, StaleBanner, StaleContent } from '@/components/insight/FilterStatus';
import StatusTabsClient, { type ProjectsViewMode } from './StatusTabsClient';
import ProjectsTimeline from './projects/timeline/ProjectsTimeline';
import { loadTimelineProjects } from './projects/timeline/loadTimelineProjects';
import { Plus } from 'lucide-react';
import {
  CATEGORY_FILTER_OPTIONS,
  normalizeCategory,
} from '@/lib/project-categories';
import {
  fromEarlierYear,
  getYearScope,
  inActiveYear,
  outOfYearTerm,
  yearLabel,
} from '@/lib/academic-year';

export const revalidate = 0;

// Shape of the lightweight stats query below — enough to bucket projects by status, spot
// what needs attention, and count videos, without pulling the full project payload.
type StatsVideo = {
  status: string;
  title: string | null;
  main_editor_id: string | null;
  delivered_at: string | null;
  due_date: string | null;
};

type StatsDeliverable = {
  id: number;
  project_id: number;
  title: string | null;
  deliverable_type?: string | null;
  status: string;
  due_date: string | null;
  delivered_at?: string | null;
  asset_url?: string | null;
  position?: number | null;
  assignee_id: string | null;
};

type StatsProject = {
  id: number;
  course_name: string | null;
  due_date: string | null;
  status: string | null;
  project_category?: string | null;
  faculty_id: number | string | null;
  term_id: number | string | null;
  lecturer_id: number | string | null;
  videos: StatsVideo[] | null;
  project_deliverables?: StatsDeliverable[] | null;
  project_assignments: { role: string }[] | null;
  // PostgREST returns a one-to-one embed as an object, but has returned an array here
  // historically, so both shapes are handled when reading it.
  feedback_submission: { submitted_at: string | null } | { submitted_at: string | null }[] | null;
};

const MAIN_EDITOR_ROLE = 'Main Editor / Videographer';

export default async function HomePage({ searchParams }: { searchParams: Promise<{ [key: string]: string | undefined }> }) {
  const supabase = await createClient();
  const resolvedSearchParams = await searchParams;

  // DCS & Instructional Designers land on their personal home (`/my-projects`) when opening
  // the bare root URL `/`. Passing `?all=1` (from the "All Projects" sidebar link) or any
  // explicit filter/tab/page stays on the full Dashboard.
  const hasExplicitDashboardIntent =
    resolvedSearchParams.all === '1' ||
    resolvedSearchParams.view !== undefined ||
    resolvedSearchParams.status !== undefined ||
    resolvedSearchParams.page !== undefined ||
    resolvedSearchParams.query !== undefined ||
    resolvedSearchParams.faculty !== undefined ||
    resolvedSearchParams.term !== undefined ||
    resolvedSearchParams.teamMember !== undefined ||
    resolvedSearchParams.lecturer !== undefined ||
    resolvedSearchParams.category !== undefined;

  if (!hasExplicitDashboardIntent) {
    const { data: { user } } = await supabase.auth.getUser();
    if (user) {
      const { data: me } = await supabase
        .from('profiles')
        .select('role')
        .eq('id', user.id)
        .single();
      if (me?.role && me.role !== 'Admin') {
        redirect('/my-projects');
      }
    }
  }

  // Pagination Logic
  const currentPage = Number(resolvedSearchParams.page) || 1;
  const itemsPerPage = 10;
  const from = (currentPage - 1) * itemsPerPage;
  const to = from + itemsPerPage - 1;

  // View Mode Logic (Normal Table view is ALWAYS the default; Timeline loads on demand)
  const viewMode: ProjectsViewMode = resolvedSearchParams.view === 'timeline' ? 'timeline' : 'table';

  // Status Filter Logic (Default to 'ongoing')
  const statusFilter = resolvedSearchParams.status || 'ongoing';

  // Filters are multi-select and arrive comma-separated. A single legacy value (from a
  // bookmark made before multi-select) parses as a one-element list, so old links still work.
  const toList = (value: string | undefined): string[] | null => {
    const parts = value?.split(',').map(v => v.trim()).filter(Boolean) ?? [];
    return parts.length > 0 ? parts : null;
  };

  const facultyIds = toList(resolvedSearchParams.faculty);
  const termIds = toList(resolvedSearchParams.term);
  const memberIds = toList(resolvedSearchParams.teamMember);
  const lecturerIds = toList(resolvedSearchParams.lecturer);
  const categories = toList(resolvedSearchParams.category);

  // A MISSING `term` means nobody has chosen and the active year applies; a PRESENT but
  // empty one means the reader cleared it and wants every year. toList() collapses both
  // to null, so the raw param is what decides.
  const termParamAbsent = resolvedSearchParams.term === undefined;

  // --- BATCH 1: independent reads run in parallel (stats, year scope, filter options) ---
  // `allStatsData` is fetched unfiltered and narrowed in memory, because the toolbar needs
  // BOTH numbers: the filtered count and the unfiltered total behind "12 of 40 in this tab".
  // `yearScope` also carries `terms`, avoiding a duplicate `terms` query.
  const [
    assignmentsResult,
    { data: allStatsData },
    yearScope,
    { data: faculties },
    { data: profiles },
    { data: lecturers },
    deliverablesStatsRes,
  ] = await Promise.all([
    memberIds
      ? supabase.from('project_assignments').select('project_id').in('profile_id', memberIds)
      : Promise.resolve({ data: null }),
    supabase
      .from('projects')
      .select('id, course_name, due_date, status, project_category, faculty_id, term_id, lecturer_id, videos(status, main_editor_id, title, delivered_at, due_date), project_assignments(role), feedback_submission(submitted_at)'),
    getYearScope(supabase),
    supabase.from('faculties').select('id, name'),
    supabase.from('profiles').select('id, full_name, role'),
    supabase.from('lecturers').select('id, name'),
    supabase
      .from('project_deliverables')
      .select('id, project_id, title, deliverable_type, status, due_date, delivered_at, asset_url, position, assignee_id')
      .order('position', { ascending: true })
      .order('id', { ascending: true }),
  ]);

  const deliverablesByProject = new Map<number, StatsDeliverable[]>();
  if (!deliverablesStatsRes.error && deliverablesStatsRes.data) {
    for (const d of deliverablesStatsRes.data as StatsDeliverable[]) {
      const list = deliverablesByProject.get(d.project_id) ?? [];
      list.push(d);
      deliverablesByProject.set(d.project_id, list);
    }
  }

  const statsTeamMemberIds: number[] | null = memberIds
    ? (assignmentsResult.data || []).map(a => a.project_id as number)
    : null;

  // Function to determine if a project is considered completed
  const isCompleted = (p: StatsProject) => {
    const fb = Array.isArray(p.feedback_submission) ? p.feedback_submission[0] : p.feedback_submission;
    const hasFeedback = Boolean(fb?.submitted_at);
    return p.status === 'Done' || hasFeedback;
  };

  // Function to determine if a project is considered active
  const isActiveStatus = (p: StatsProject) => {
    if (isCompleted(p)) return false;
    return !['Pending', 'Cancelled'].includes(p.status || 'Active');
  };

  const trackedProjects = ((allStatsData ?? []) as StatsProject[]).map(p => ({
    ...p,
    project_deliverables: deliverablesByProject.get(p.id) ?? [],
  }));

  // --- ACADEMIC YEAR SCOPE ---
  //
  // A project's term says which term the COURSE is for, not when the work happens. Those
  // come apart in both directions: a 1251 course can still be in production a year later,
  // and a 1262 course is often recorded during 1252. So the year cannot gate what counts
  // as live work — an earlier version of this scoped live projects to the active year
  // plus backwards carry-over only, which silently hid a project people were working on
  // because its term had not started yet.
  //
  // The rule that replaced it:
  //   · UNFINISHED work is always in scope, whatever term it is for — ongoing AND parked
  //     alike. Out-of-year work is labelled (see outOfYearTerm), never hidden.
  //   · COMPLETED work is scoped to the active year, because that is a reporting question
  //     and the term is what a report is about.
  //
  // Parked work counts as unfinished here, and that is deliberate. An earlier version
  // scoped it with the completed work, which meant two Pending projects from 1251 dropped
  // out of the dashboard the moment the year advanced — and the Pending tab is built from
  // this same scope, so there was no view left that could reach them. A Pending project is
  // a decision somebody still owes; it does not expire because a year rolled over.
  //
  // An explicit term filter overrides all of it; see shouldScopeToYear.
  // Scope only when nobody has expressed a term preference at all. An empty term param
  // is a preference: "every year".
  const scopingToYear = yearScope.active != null && termParamAbsent;

  /** Live work for a term whose year has already passed — behind its intended term. */
  const isBehind = (p: StatsProject) =>
    scopingToYear && isActiveStatus(p) && fromEarlierYear(p, yearScope);

  const inScope = (p: StatsProject) =>
    !scopingToYear || !isCompleted(p) || inActiveYear(p, yearScope);

  const everyProject = trackedProjects.filter(inScope);

  const matchesDimensions = (p: StatsProject) =>
    (!facultyIds || facultyIds.includes(String(p.faculty_id))) &&
    (!termIds || termIds.includes(String(p.term_id))) &&
    (!lecturerIds || lecturerIds.includes(String(p.lecturer_id))) &&
    (!categories || categories.includes(normalizeCategory(p.project_category))) &&
    (statsTeamMemberIds === null || statsTeamMemberIds.includes(p.id));

  const allProjects = everyProject.filter(matchesDimensions);

  // Work running behind its intended term is counted separately from the rest of the
  // queue, so neither number quietly absorbs the other. Work recorded AHEAD of its term
  // is not split out — it is ordinary production, just early, and it stays in Ongoing
  // with a quiet pill rather than being treated as an anomaly.
  const behindProjects = allProjects.filter(isBehind);
  const behindVideos = behindProjects.reduce((acc, p) =>
    acc + (p.videos ?? []).filter(v => v.status !== 'Done').length, 0
  );
  const behindIds = new Set(behindProjects.map(p => p.id));

  // Which year(s) the debt is from. Usually one, but nothing stops work surviving two
  // year-ends, so the label degrades to a count rather than naming the wrong year.
  const behindYears = [
    ...new Set(behindProjects.map(p => yearLabel(p, yearScope)).filter(Boolean)),
  ] as string[];
  const previousYearName =
    behindYears.length === 1 ? behindYears[0]
      : behindYears.length > 1 ? `${behindYears.length} earlier years`
        : null;

  // Every live project in scope, carry-over included. The status TABS read from this, so
  // a carried-over project is still reachable under "Ongoing" — it is live work, and
  // giving it its own card must not make it unclickable everywhere else.
  const globalIncomplete = allProjects.filter(p => isActiveStatus(p));

  // The cards split that total in two: this year's commitment, and last year's debt.
  // Disjoint by construction, so the two figures add back up to globalIncomplete.
  const ongoingProjects = globalIncomplete.filter(p => !behindIds.has(p.id));

  const globalComplete = allProjects.filter(p => isCompleted(p));
  const globalPending = allProjects.filter(p => !isCompleted(p) && p.status === 'Pending');
  const globalCancelled = allProjects.filter(p => !isCompleted(p) && p.status === 'Cancelled');

  // Same buckets, ignoring the dimension filters — the denominator for the scope note.
  const unfilteredTotals: Record<string, number> = {
    ongoing: everyProject.filter(p => isActiveStatus(p)).length,
    completed: everyProject.filter(p => isCompleted(p)).length,
    pending: everyProject.filter(p => !isCompleted(p) && p.status === 'Pending').length,
    cancelled: everyProject.filter(p => !isCompleted(p) && p.status === 'Cancelled').length,
  };

  // Compute honest deliverable-level deadline state once per ongoing project:
  // respects per-video due dates and never counts Review or 100%-approved courses as team-overdue.
  const deadlineByProject = new Map(
    globalIncomplete.map(p => [p.id, projectDeadlineState(p)]),
  );

  const overdueProjects = globalIncomplete.filter(
    p => deadlineByProject.get(p.id)?.kind === 'team_overdue',
  );
  const globalOverdue = overdueProjects.length;

  // The team-owed items actually past their effective deadline behind the overdue count.
  const globalOverdueVideos = overdueProjects.reduce((acc, p) => {
    const dl = deadlineByProject.get(p.id);
    if (!dl) return acc;
    return acc + (dl.overdueItemCount > 0 ? dl.overdueItemCount : dl.teamOwedCount);
  }, 0);

  const undeliveredVideos = (projects: StatsProject[]) =>
    projects.reduce((acc, p) => acc + (p.videos ?? []).filter(v => v.status !== 'Done').length, 0);

  const ongoingVideos = undeliveredVideos(ongoingProjects);

  // Videos finished inside the scope, deliberately NOT limited to videos in completed
  // projects. A live project can be a hundred videos deep with more to come, and that
  // delivered work is real. Pending and Cancelled are excluded so this counts the same
  // universe of work as the completion percentage beside it.
  const globalCompletedVideos = allProjects
    .filter(p => !behindIds.has(p.id) && !['Pending', 'Cancelled'].includes(p.status || 'Active'))
    .reduce((acc, p) => acc + (p.videos ?? []).filter(v => v.status === 'Done').length, 0);

  // --- NEEDS ATTENTION: triage lists, live projects only ---
  const now = new Date();
  const daysSince = (iso: string) => Math.max(0, Math.round((now.getTime() - new Date(iso).getTime()) / 86_400_000));

  const overdueItems: OverdueItem[] = overdueProjects
    .map(p => {
      const dl = deadlineByProject.get(p.id)!;
      return {
        projectId: p.id,
        courseName: p.course_name ?? `Project ${p.id}`,
        daysLate: dl.daysLate,
        remaining: dl.teamOwedCount,
        overdueItemCount: dl.overdueItemCount,
        isPerItemDeadline: dl.isPerItemDeadline,
        // Present only when the term sits outside the active year, so the pill appears
        // where it informs. Overdue and out-of-year are independent facts: a project can be
        // late for a term that has not even started.
        outOfYearTerm: scopingToYear ? outOfYearTerm(p, yearScope) : null,
      };
    })
    .sort((a, b) => b.daysLate - a.daysLate);

  // Ongoing projects whose videos are 100% approved — no longer overdue or in production,
  // just waiting on lecturer feedback submission or final status closeout.
  const readyToCloseItems: ReadyToCloseItem[] = globalIncomplete
    .filter(p => deadlineByProject.get(p.id)?.kind === 'all_items_done')
    .map(p => {
      const dl = deadlineByProject.get(p.id)!;
      return {
        projectId: p.id,
        courseName: p.course_name ?? `Project ${p.id}`,
        totalItems: dl.totalItemCount,
        outOfYearTerm: scopingToYear ? outOfYearTerm(p, yearScope) : null,
      };
    })
    .sort((a, b) => b.totalItems - a.totalItems);

  // Every video sitting with a lecturer, whether or not its wait can be measured, grouped
  // by course. Chasing is one conversation per lecturer rather than per video — 20 videos
  // in review turned out to be 2 courses, and a preview of four video titles from the same
  // course read as four separate courses.
  //
  // delivered_at only exists for hand-offs made after delivery tracking was added, so older
  // ones contribute no measurable wait — the video is still in the queue and must be
  // counted. Excluding them made the headline read 0 while videos were plainly in Review.
  const reviewByProject = new Map<number, ReviewGroup>();
  globalIncomplete.forEach(p => {
    (p.videos ?? []).forEach(v => {
      if (v.status !== 'Review') return;
      const group = reviewByProject.get(p.id) ?? {
        projectId: p.id,
        courseName: p.course_name ?? `Project ${p.id}`,
        videoCount: 0,
        longestWait: null,
        undatedCount: 0,
      };
      group.videoCount++;
      const waited = v.delivered_at ? daysSince(v.delivered_at) : null;
      if (waited == null) group.undatedCount++;
      else group.longestWait = Math.max(group.longestWait ?? 0, waited);
      reviewByProject.set(p.id, group);
    });
  });

  // Longest measurable wait first, then the biggest pile. Undated groups sort after dated
  // ones rather than to zero — unknown is not the same as "just sent".
  const reviewGroups = [...reviewByProject.values()].sort(
    (a, b) => (b.longestWait ?? -1) - (a.longestWait ?? -1) || b.videoCount - a.videoCount
  );
  const reviewVideoCount = reviewGroups.reduce((sum, g) => sum + g.videoCount, 0);
  const reviewUndated = reviewGroups.reduce((sum, g) => sum + g.undatedCount, 0);

  // A video with no main_editor_id is NOT necessarily unassigned: when the per-video override
  // is empty the project's 'Main Editor / Videographer' assignment stands in, and that is what
  // the project page shows. Only a video with neither is genuinely nobody's job. Testing the
  // video column alone reported 31 unassigned videos that all had an editor.
  const unassignedItems: UnassignedItem[] = globalIncomplete
    .filter(p => !(p.project_assignments ?? []).some(a => a.role === MAIN_EDITOR_ROLE))
    .map(p => ({
      projectId: p.id,
      courseName: p.course_name ?? `Project ${p.id}`,
      count: (p.videos ?? []).filter(v => v.status !== 'Done' && !v.main_editor_id).length,
    }))
    .filter(item => item.count > 0)
    .sort((a, b) => b.count - a.count);

  // Separate and much softer signal: videos that lean on the project-level editor rather than
  // naming one. They are covered operationally, but analytics credits editing work per video
  // (AI_README §8), so this work will not be credited to anyone until an editor is set.
  const inheritedEditorVideos = globalIncomplete
    .filter(p => (p.project_assignments ?? []).some(a => a.role === MAIN_EDITOR_ROLE))
    .reduce((sum, p) => sum + (p.videos ?? []).filter(v => v.status !== 'Done' && !v.main_editor_id).length, 0);

  // --- MAIN DATA QUERY ---
  let query = supabase
    .from('projects')
    .select('*, created_at, due_date, lecturers(name), faculties(name), prodi(name), videos(*, profiles(full_name)), project_assignments(*, profiles(full_name)), feedback_submission(submitted_at)', { count: 'exact' });

  // 1. Text Search
  if (resolvedSearchParams.query) {
    query = query.ilike('course_name', `%${resolvedSearchParams.query}%`);
  }

  // 2. Dropdown Filters
  if (facultyIds) {
    query = query.in('faculty_id', facultyIds);
  }
  if (termIds) {
    query = query.in('term_id', termIds);
  }
  // No filter on project_assignments here, deliberately. Filtering an embedded resource
  // without !inner does NOT narrow the parent rows — it strips the embed down to matching
  // children, which made the "Main Editor/Videographer" column read "Unassigned" on every
  // row whenever a member filter was active. The member narrowing is already applied
  // correctly through validProjectIds below, computed from statsTeamMemberIds.

  // 3. Status Filtering using pre-computed IDs
  let validProjectIds: number[] = [];
  if (statusFilter === 'completed') {
    validProjectIds = globalComplete.map(p => p.id);
  } else if (statusFilter === 'pending') {
    validProjectIds = globalPending.map(p => p.id);
  } else if (statusFilter === 'cancelled') {
    validProjectIds = globalCancelled.map(p => p.id);
  } else {
    validProjectIds = globalIncomplete.map(p => p.id);
  }

  // Branch strictly by view mode: the default Table view runs zero timeline queries,
  // while Timeline loads all matching projects + stage/deadline history on demand.
  let tableRows: Project[] = [];
  let totalPages = 0;
  let filteredCount = 0;
  let timelineData: Awaited<ReturnType<typeof loadTimelineProjects>> | null = null;

  if (viewMode === 'timeline') {
    const profileNamesById = new Map<string, string>(
      (profiles ?? []).map(pr => [String(pr.id), pr.full_name || '']),
    );
    timelineData = await loadTimelineProjects(supabase, {
      validProjectIds,
      searchQuery: resolvedSearchParams.query,
      facultyIds,
      termIds,
      scopingToYear,
      yearScope,
      profileNamesById,
    });
    filteredCount = timelineData.projects.length;
  } else {
    // The stat cards deliberately do NOT filter this table. Clicking one used to hide every
    // other project, which is the opposite of what a dashboard is for: the list is the work,
    // and a summary tile should not be able to take most of it away. The cards summarise;
    // the tabs and the filter bar are what narrow.
    // Skip the paginated round trip entirely when no projects match the active tab/filters.
    const { data: projects, error, count } = validProjectIds.length > 0
      ? await query
        .in('id', validProjectIds)
        .order('due_date', { ascending: true })
        .range(from, to)
      : { data: [], error: null, count: 0 };

    if (error) {
      console.error('Dashboard fetch error:', error);
      return <p>Error fetching projects: {error.message}</p>;
    }

    totalPages = Math.ceil((count || 0) / itemsPerPage);
    filteredCount = count ?? 0;

    // Tag the rows the table will render, so a project for a term outside the active year
    // explains itself in place rather than looking like a stray.
    tableRows = ((projects ?? []) as Project[]).map(p => ({
      ...p,
      project_deliverables: deliverablesByProject.get(p.id) as Project['project_deliverables'],
      outOfYearTerm: scopingToYear ? outOfYearTerm({ term_id: p.term_id }, yearScope) : null,
    }));
  }

  // Terms nest under their academic year in the dropdown, so picking a whole year is one
  // click on its heading rather than knowing which three codes belong to it. The active
  // year sorts first; the rest run newest to oldest.
  const yearById = new Map(yearScope.years.map(y => [y.id, y]));
  const termOptions = yearScope.terms.map(t => {
    const year = t.academic_year_id != null ? yearById.get(t.academic_year_id) : undefined;
    return {
      value: String(t.id),
      label: t.name,
      group: year?.name,
      groupOrder: year ? (year.is_active ? -1 : 1000 - Number(year.code)) : undefined,
    };
  });

  return (
    <FilterStatusProvider>
    <div className="min-h-screen bg-[#f6f8fb]">
      <StaleBanner top="top-20" />

      <PageHeader
        title="Projects"
        meta={
          scopingToYear && yearScope.active ? (
            <span className="inline-flex h-[30px] items-center rounded-full border border-slate-200 bg-slate-50 px-3 text-[13px] font-medium text-slate-600 sm:h-8">
              Active year: {yearScope.active.name}
            </span>
          ) : undefined
        }
        actions={
          <Link
            href="/projects/new"
            className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg bg-[var(--brand)] px-4 py-2 text-[13.5px] font-medium text-white shadow-2xs transition-colors duration-150 hover:bg-[var(--brand-hover)]"
          >
            <Plus className="h-4 w-4" strokeWidth={2.25} />
            New project
          </Link>
        }
      />

      <div className="space-y-5 px-5 py-6 sm:px-8">
        <StaleContent>
          <div className="space-y-5">
            <DashboardStats
              totalActive={ongoingProjects.length}
              videosInProduction={ongoingVideos}
              behindProjects={behindProjects.length}
              behindVideos={behindVideos}
              behindFromYear={behindProjects.length > 0 ? previousYearName : null}
              overdueProjects={globalOverdue}
              overdueVideos={globalOverdueVideos}
              totalCompleted={globalComplete.length}
              videosCompleted={globalCompletedVideos}
              activeYearName={scopingToYear ? yearScope.active?.name ?? null : null}
            />

            <NeedsAttention
              overdue={overdueItems}
              inReview={reviewGroups}
              reviewVideoCount={reviewVideoCount}
              unassigned={unassignedItems}
              readyToClose={readyToCloseItems}
              reviewUndated={reviewUndated}
              inheritedEditorVideos={inheritedEditorVideos}
            />
          </div>
        </StaleContent>

        {/* Unified Projects Workspace: status tabs + view switcher + flush filter bar + table/timeline */}
        <StatusTabsClient
          statusFilter={statusFilter}
          viewMode={viewMode}
          counts={{
            ongoing: globalIncomplete.length,
            completed: globalComplete.length,
            pending: globalPending.length,
            cancelled: globalCancelled.length,
          }}
          toolbar={
            <DashboardFilters
              embedded
              categories={CATEGORY_FILTER_OPTIONS}
              faculties={(faculties ?? []).map(f => ({ value: String(f.id), label: f.name }))}
              terms={termOptions}
              teamMembers={memberOptions(profiles)}
              lecturers={(lecturers ?? []).map(l => ({ value: String(l.id), label: l.name ?? '' }))}
              activeYearName={scopingToYear ? yearScope.active?.name ?? null : null}
              filteredCount={filteredCount}
              totalCount={unfilteredTotals[statusFilter] ?? 0}
            />
          }
        >
          <StaleContent>
            {viewMode === 'timeline' && timelineData ? (
              <ProjectsTimeline
                projects={timelineData.projects}
                todayStr={timelineData.todayStr}
                hasExactHistoryTable={timelineData.hasExactHistoryTable}
              />
            ) : (
              <>
                <DataTable embedded columns={columns} data={tableRows} />
                {totalPages > 1 && (
                  <div className="border-t border-slate-100 bg-slate-50/40 px-4 py-3.5 sm:px-5">
                    <Pagination
                      currentPage={currentPage}
                      totalPages={totalPages}
                      hasNextPage={currentPage < totalPages}
                      hasPrevPage={currentPage > 1}
                    />
                  </div>
                )}
              </>
            )}
          </StaleContent>
        </StatusTabsClient>
      </div>
    </div>
    </FilterStatusProvider>
  );
}
