// src/app/workload/page.tsx
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { getYearScope, outOfYearTerm } from '@/lib/academic-year';
import { projectDeadlineState } from '@/lib/dates';
import { isProjectOngoing, type MetricProject } from '@/lib/reports/metrics';
import { MAIN_EDITOR_ROLE } from '@/lib/constants';
import { isVideoAi, normalizeCategory } from '@/lib/project-categories';
import { PageHeader } from '@/components/PageHeader';
import { TYPE } from '@/components/projects/FormPrimitives';
import { cn } from '@/lib/utils';
import WorkloadList, {
  type WorkloadMember,
  type WorkloadProjectItem,
} from './WorkloadList';

export const revalidate = 0;

type RawVideo = {
  id: number;
  title: string;
  status: string;
  due_date: string | null;
  main_editor_id: string | null;
  revision_notes: string | null;
  audio_done?: boolean | null;
  is_ai_video?: boolean | null;
};

type RawDeliverable = {
  id: number;
  project_id: number;
  title: string;
  deliverable_type?: string | null;
  status: string;
  due_date: string | null;
  assignee_id: string | null;
  revision_notes?: string | null;
};

type RawProject = {
  id: number;
  course_name: string;
  status: string | null;
  due_date: string | null;
  term_id: number | null;
  project_category: string | null;
  work_scope?: string[] | null;
  requester_name: string | null;
  faculties: { name: string } | { name: string }[] | null;
  lecturers: { name: string } | { name: string }[] | null;
  videos: RawVideo[] | null;
  project_deliverables?: RawDeliverable[] | null;
  project_assignments:
    | { id: number; profile_id: string; role: string; created_at: string }[]
    | null;
  feedback_submission:
    | { submitted_at: string | null }
    | { submitted_at: string | null }[]
    | null;
};

type RawProfile = {
  id: string;
  full_name: string;
  role: string | null;
  default_project_role?: string | null;
  is_active?: boolean | null;
};

export default async function WorkloadPage({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | undefined }>;
}) {
  const supabase = await createClient();
  const resolved = await searchParams;

  const fetchWorkloadProjects = (includeAudioDone: boolean) =>
    supabase
      .from('projects')
      .select(`
        id,
        course_name,
        status,
        due_date,
        term_id,
        project_category,
        work_scope,
        requester_name,
        faculties ( name ),
        lecturers ( name ),
        videos ( id, title, status, due_date, main_editor_id, revision_notes${includeAudioDone ? ', audio_done, is_ai_video' : ''} ),
        project_assignments ( id, profile_id, role, created_at ),
        feedback_submission ( submitted_at )
      `)
      .order('due_date', { ascending: true });

  const fetchDeliverables = (includeRevision: boolean) =>
    supabase
      .from('project_deliverables')
      .select(
        includeRevision
          ? 'id, project_id, title, deliverable_type, status, due_date, assignee_id, revision_notes'
          : 'id, project_id, title, deliverable_type, status, due_date, assignee_id',
      )
      .order('position', { ascending: true })
      .order('id', { ascending: true });

  const [{ data: { user } }, profilesRes, initialProjectsRes, yearScope, initialDeliverablesRes] = await Promise.all([
    supabase.auth.getUser(),
    supabase
      .from('profiles')
      .select('id, full_name, role, default_project_role, is_active')
      .order('full_name'),
    fetchWorkloadProjects(true),
    getYearScope(supabase),
    fetchDeliverables(true),
  ]);

  const projectsRes =
    initialProjectsRes.error?.code === '42703'
      ? await fetchWorkloadProjects(false)
      : initialProjectsRes;

  const deliverablesRes =
    initialDeliverablesRes.error?.code === '42703'
      ? await fetchDeliverables(false)
      : initialDeliverablesRes;

  const deliverablesByProject = new Map<number, RawDeliverable[]>();
  if (!deliverablesRes.error && deliverablesRes.data) {
    for (const d of deliverablesRes.data as unknown as RawDeliverable[]) {
      const list = deliverablesByProject.get(d.project_id) ?? [];
      list.push(d);
      deliverablesByProject.set(d.project_id, list);
    }
  }

  if (!user) {
    redirect('/login');
  }

  // Graceful fallback if optional columns (`is_active`, `default_project_role`) aren't migrated
  const rawProfiles: RawProfile[] =
    profilesRes.error?.code === '42703'
      ? ((
          await supabase
            .from('profiles')
            .select('id, full_name, role')
            .order('full_name')
        ).data ?? [])
      : ((profilesRes.data ?? []) as RawProfile[]);

  if (projectsRes.error) {
    console.error('Error fetching workload projects:', projectsRes.error);
    return (
      <div className="min-h-full bg-slate-100/90 p-8">
        <div className="mx-auto max-w-3xl rounded-2xl border border-red-200 bg-red-50 p-6 text-sm text-red-800">
          Could not load team workload right now. Please refresh or check your connection.
        </div>
      </div>
    );
  }

  // --- ACADEMIC YEAR SCOPE ---
  // Default view shows ALL live ongoing work across terms (labelling carry-over/ahead work via
  // OutOfYearPill) so nobody finishing an earlier term looks free. Picking a specific year
  // narrows strictly to that year's terms.
  const requestedYear = resolved.year ?? null;
  const showingAllYears = requestedYear === 'all';
  const pickedYear =
    requestedYear && requestedYear !== 'all'
      ? yearScope.years.find(y => String(y.id) === requestedYear) ?? null
      : null;

  const scopedTermIds = pickedYear
    ? new Set(
        Object.entries(yearScope.termYearName)
          .filter(([, name]) => name === pickedYear.name)
          .map(([id]) => Number(id)),
      )
    : null;

  const usingDefaultScope = !showingAllYears && !pickedYear && yearScope.active != null;

  const allOngoingProjects = ((projectsRes.data ?? []) as unknown as RawProject[])
    .filter(p => {
      if (!isProjectOngoing(p as unknown as MetricProject)) return false;
      if (scopedTermIds && !scopedTermIds.has(Number(p.term_id))) return false;
      return true;
    })
    .map(p => ({
      ...p,
      project_deliverables: deliverablesByProject.get(p.id) ?? [],
    }));

  const currentProfile = rawProfiles.find(p => p.id === user.id);
  const isAdmin = currentProfile?.role === 'Admin';

  // Only active staff with an approved role appear on the capacity board
  const activeProfiles = rawProfiles.filter(
    p => Boolean(p.role) && p.is_active !== false,
  );

  // Build per-member workload respecting project_assignments, per-video main_editor_id (§8),
  // AND per-deliverable assignee_id so non-video roles see accurate deliverable load.
  const NON_VIDEO_SPECIALTIES = new Set([
    'Graphic Designer',
    'Documenter / Photographer',
    'Live Stream Operator',
    'Presenter / Trainer',
    'Copywriter',
  ]);

  const members: WorkloadMember[] = activeProfiles.map(profile => {
    const memberProjects: WorkloadProjectItem[] = [];
    let editorRemainingVideos = 0;
    let supportRemainingVideos = 0;
    let remainingDeliverablesTotal = 0;
    let totalRevisionItems = 0;
    let totalReviewItems = 0;
    let overdueProjects = 0;

    for (const proj of allOngoingProjects) {
      const videos = proj.videos ?? [];
      const deliverables = proj.project_deliverables ?? [];
      const myAssignments = (proj.project_assignments ?? []).filter(
        a => a.profile_id === profile.id,
      );
      const myEditedActiveVideos = videos.filter(
        v => v.main_editor_id === profile.id && v.status !== 'Done',
      );
      const myEditedAllVideos = videos.filter(v => v.main_editor_id === profile.id);
      const myAllDeliverables = deliverables.filter(d => d.assignee_id === profile.id);
      const myActiveDeliverables = myAllDeliverables.filter(d => d.status !== 'Done');

      if (
        myAssignments.length === 0 &&
        myEditedActiveVideos.length === 0 &&
        myActiveDeliverables.length === 0
      ) {
        continue;
      }

      const roles = Array.from(new Set(myAssignments.map(a => a.role)));
      if (roles.length === 0 && myEditedActiveVideos.length > 0) {
        roles.push('Video Editor (override)');
      } else if (roles.length === 0 && myActiveDeliverables.length > 0) {
        roles.push('Deliverable Owner');
      }

      // Scope videos & deliverables to this member when directly assigned per item.
      const isDirectEditor = myEditedAllVideos.length > 0;
      const isDirectDeliverableOwner = myAllDeliverables.length > 0;
      const isNonVideoSpecialistOnProj =
        !isDirectEditor &&
        roles.length > 0 &&
        roles.every(r => NON_VIDEO_SPECIALTIES.has(r) || r === 'Deliverable Owner');

      const scopedVideos = isDirectEditor
        ? myEditedAllVideos
        : isNonVideoSpecialistOnProj && deliverables.length > 0
          ? []
          : videos;
      const scopedDeliverables = isDirectDeliverableOwner ? myAllDeliverables : deliverables;

      const remainingVideos = scopedVideos.filter(v => v.status !== 'Done');
      const doneVideos = scopedVideos.length - remainingVideos.length;
      const teamOwedVideos = remainingVideos.filter(v => v.status !== 'Review');

      const remainingDelivs = scopedDeliverables.filter(d => d.status !== 'Done');
      const doneDelivs = scopedDeliverables.length - remainingDelivs.length;
      const teamOwedDelivs = remainingDelivs.filter(d => d.status !== 'Review');

      const videoRevisionCount = scopedVideos.filter(
        v => v.status === 'Video Editing' && Boolean(v.revision_notes),
      ).length;
      const deliverableRevisionCount = scopedDeliverables.filter(
        d => d.status === 'In Progress' && Boolean(d.revision_notes),
      ).length;
      const revisionCount = videoRevisionCount + deliverableRevisionCount;

      const reviewCount =
        scopedVideos.filter(v => v.status === 'Review').length +
        scopedDeliverables.filter(d => d.status === 'Review').length;

      // Single shared deadline evaluation scoped to THIS member's own items when applicable
      const dlState = projectDeadlineState(proj, { forMemberId: profile.id });
      const isOverdue = dlState.kind === 'team_overdue';
      if (isOverdue) overdueProjects++;

      // Separate direct editing load (`main_editor_id` team-owed, excluding Review),
      // Sound Engineer audio-pending load, and deliverable load.
      const myTeamOwedVideos = myEditedActiveVideos.filter(v => v.status !== 'Review');
      const isSoundEngineerOnlyOnProject =
        !isDirectEditor && roles.length > 0 && roles.every(r => r === 'Sound Engineer');
      const audioPendingVideos = teamOwedVideos.filter(
        v => !v.audio_done && !isVideoAi(v, proj.work_scope),
      );
      const hasNonEditorRole = roles.some(
        r => r !== MAIN_EDITOR_ROLE && r !== 'Video Editor (override)',
      );

      if (isDirectEditor) {
        editorRemainingVideos += myTeamOwedVideos.length;
      }
      if (isSoundEngineerOnlyOnProject) {
        supportRemainingVideos += audioPendingVideos.length;
      } else if (isNonVideoSpecialistOnProj) {
        // Non-video specialists (Graphic Designer, Copywriter, Documenter, etc.) own deliverables, not video counts
        remainingDeliverablesTotal += teamOwedDelivs.length;
      } else if (hasNonEditorRole) {
        supportRemainingVideos += teamOwedVideos.length;
        remainingDeliverablesTotal += teamOwedDelivs.length;
      } else if (!isDirectEditor && roles.includes(MAIN_EDITOR_ROLE)) {
        editorRemainingVideos += teamOwedVideos.length;
      } else if (isDirectDeliverableOwner) {
        remainingDeliverablesTotal += teamOwedDelivs.length;
      }

      totalRevisionItems += revisionCount;
      totalReviewItems += reviewCount;

      const facultyObj = Array.isArray(proj.faculties) ? proj.faculties[0] : proj.faculties;
      const lecturerObj = Array.isArray(proj.lecturers) ? proj.lecturers[0] : proj.lecturers;

      memberProjects.push({
        projectId: proj.id,
        courseName: proj.course_name,
        category: normalizeCategory(proj.project_category),
        roles,
        subtitle: lecturerObj?.name || proj.requester_name || facultyObj?.name || null,
        deadlineKind: dlState.kind,
        effectiveDueDate: dlState.effectiveDueDate,
        daysLeft: dlState.daysLeft,
        overdueItemCount: dlState.overdueItemCount,
        outOfYearTerm: usingDefaultScope ? outOfYearTerm(proj, yearScope) : null,
        totalVideos: scopedVideos.length,
        doneVideos,
        remainingVideos: remainingVideos.length,
        totalDeliverables: scopedDeliverables.length,
        doneDeliverables: doneDelivs,
        remainingDeliverables: remainingDelivs.length,
        myEditedRemaining: myTeamOwedVideos.length,
        myEditedTotal: myEditedAllVideos.length,
        revisionCount,
        reviewCount,
        videos: scopedVideos.map(v => ({
          id: v.id,
          title: v.title,
          status: v.status,
          isMine: v.main_editor_id === profile.id,
          hasRevision: v.status === 'Video Editing' && Boolean(v.revision_notes),
        })),
        deliverables: scopedDeliverables.map(d => ({
          id: d.id,
          title: d.title,
          deliverableType: d.deliverable_type || 'Deliverable',
          status: d.status,
          isMine: d.assignee_id === profile.id,
          hasRevision: d.status === 'In Progress' && Boolean(d.revision_notes),
        })),
      });
    }

    // Sort projects inside each person's card: team-overdue first, then soonest upcoming, then waiting on lecturer / all done
    memberProjects.sort((a, b) => {
      const rank = (k: WorkloadProjectItem['deadlineKind']) =>
        k === 'team_overdue'
          ? 0
          : k === 'team_upcoming'
            ? 1
            : k === 'undated'
              ? 2
              : k === 'waiting_lecturer'
                ? 3
                : 4;
      const rDiff = rank(a.deadlineKind) - rank(b.deadlineKind);
      if (rDiff !== 0) return rDiff;
      const da = a.daysLeft ?? 99999;
      const db = b.daysLeft ?? 99999;
      return da - db || a.courseName.localeCompare(b.courseName);
    });

    const activeWorkProjects = memberProjects.filter(
      p => p.deadlineKind !== 'all_items_done' && p.deadlineKind !== 'waiting_lecturer',
    );
    const totalRemainingVideos = memberProjects.reduce((s, p) => s + p.remainingVideos, 0);
    const isVideoEditor =
      profile.role === 'Digital Content Specialist' && !profile.default_project_role;
    const isSoundEngineer = profile.default_project_role === 'Sound Engineer';
    const isNonVideoSpecialist = Boolean(
      profile.default_project_role && NON_VIDEO_SPECIALTIES.has(profile.default_project_role),
    );

    // Role-aware primary load metric for the middle card stat
    let primaryMetricLabel: string;
    let primaryMetricCount: number;
    if (isSoundEngineer) {
      primaryMetricCount = supportRemainingVideos + remainingDeliverablesTotal;
      primaryMetricLabel =
        remainingDeliverablesTotal > 0 && supportRemainingVideos > 0
          ? 'Items left'
          : 'Audio pending';
    } else if (isNonVideoSpecialist) {
      primaryMetricCount = remainingDeliverablesTotal + editorRemainingVideos;
      primaryMetricLabel =
        editorRemainingVideos > 0 && remainingDeliverablesTotal > 0
          ? 'Items left'
          : 'Deliverables left';
    } else if (isVideoEditor) {
      primaryMetricCount = editorRemainingVideos + remainingDeliverablesTotal;
      primaryMetricLabel =
        remainingDeliverablesTotal > 0 && editorRemainingVideos === 0
          ? 'Deliverables left'
          : remainingDeliverablesTotal > 0
            ? 'Items left'
            : 'Videos left';
    } else {
      primaryMetricCount = supportRemainingVideos + remainingDeliverablesTotal;
      primaryMetricLabel =
        remainingDeliverablesTotal > 0 && supportRemainingVideos === 0
          ? 'Deliverables left'
          : remainingDeliverablesTotal > 0
            ? 'Items left'
            : 'Videos left';
    }

    const loadScore = primaryMetricCount * 100 + activeWorkProjects.length;

    const loadTier: WorkloadMember['loadTier'] =
      activeWorkProjects.length === 0
        ? 'available'
        : primaryMetricCount >= 15 || activeWorkProjects.length >= 6 || overdueProjects >= 2
          ? 'heavy'
          : 'active';

    return {
      id: profile.id,
      fullName: profile.full_name,
      role: profile.role || 'Digital Content Specialist',
      defaultSpecialty: profile.default_project_role ?? null,
      isVideoEditor,
      primaryMetricLabel,
      primaryMetricCount,
      loadTier,
      loadScore,
      ongoingCount: memberProjects.length,
      editorRemainingVideos,
      supportRemainingVideos,
      remainingDeliverables: remainingDeliverablesTotal,
      totalRemainingVideos,
      revisionVideos: totalRevisionItems,
      reviewVideos: totalReviewItems,
      overdueProjects,
      projects: memberProjects,
    };
  });

  // Global capacity strip totals (unique projects, videos & deliverables — never double-counted across roles!)
  const totalOngoingProjects = allOngoingProjects.length;
  const totalBehindTerm = usingDefaultScope
    ? allOngoingProjects.filter(p => outOfYearTerm(p, yearScope)?.direction === 'behind').length
    : 0;
  const totalActiveVideos = allOngoingProjects.reduce(
    (sum, p) => sum + (p.videos ?? []).filter(v => v.status !== 'Done').length,
    0,
  );
  const totalActiveDeliverables = allOngoingProjects.reduce(
    (sum, p) => sum + (p.project_deliverables ?? []).filter(d => d.status !== 'Done').length,
    0,
  );
  const totalRevisionsGlobal = allOngoingProjects.reduce(
    (sum, p) =>
      sum +
      (p.videos ?? []).filter(v => v.status === 'Video Editing' && Boolean(v.revision_notes))
        .length +
      (p.project_deliverables ?? []).filter(
        d => d.status === 'In Progress' && Boolean(d.revision_notes),
      ).length,
    0,
  );
  const totalInReviewGlobal = allOngoingProjects.reduce(
    (sum, p) =>
      sum +
      (p.videos ?? []).filter(v => v.status === 'Review').length +
      (p.project_deliverables ?? []).filter(d => d.status === 'Review').length,
    0,
  );
  // Availability tracks Video Editors specifically: DCS staff without a dedicated
  // non-editing specialty (`Sound Engineer`, `Graphic Designer`, etc.) who have 0 active editing work
  const videoEditors = members.filter(m => m.isVideoEditor);
  const availableEditors = videoEditors.filter(m => m.loadTier === 'available');
  const lightestEditor =
    videoEditors.length > 0
      ? [...videoEditors].sort(
          (a, b) =>
            a.editorRemainingVideos - b.editorRemainingVideos ||
            a.ongoingCount - b.ongoingCount ||
            a.fullName.localeCompare(b.fullName),
        )[0]
      : null;

  const scopeName = showingAllYears
    ? 'All years'
    : pickedYear?.name ?? yearScope.active?.name ?? 'All years';

  const yearOptions = [
    ...yearScope.years.map(y => ({
      key: String(y.id),
      label: y.is_active ? `${y.name} (active)` : y.name,
      href: y.is_active ? '/workload' : `/workload?year=${y.id}`,
      current: y.is_active ? requestedYear == null : requestedYear === String(y.id),
    })),
    { key: 'all', label: 'All years', href: '/workload?year=all', current: showingAllYears },
  ];

  return (
    <div className="min-h-full bg-[#f6f8fb]">
      <PageHeader
        title="Team Workload"
        actions={
          yearScope.years.length > 0 ? (
            <nav
              aria-label="Academic year scope"
              className="flex flex-wrap items-center gap-1 rounded-xl border border-slate-200/90 bg-slate-50/80 p-1"
            >
              {yearOptions.map(option => (
                <Link
                  key={option.key}
                  href={option.href}
                  className={cn(
                    'rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors duration-150 sm:text-[13px]',
                    option.current
                      ? 'bg-white text-[color:var(--brand-ink)] shadow-2xs ring-1 ring-[var(--brand-border)]'
                      : 'text-slate-600 hover:bg-white/70 hover:text-slate-900',
                  )}
                >
                  {option.label}
                </Link>
              ))}
            </nav>
          ) : undefined
        }
      />

      <div className="mx-auto w-full max-w-[1440px] space-y-6 px-5 py-6 sm:px-8">
        {/* 4-Column Capacity Snapshot Strip */}
        <section className="overflow-hidden rounded-2xl border border-slate-300/80 bg-white shadow-sm">
          <div className="grid grid-cols-1 divide-y divide-slate-200/80 sm:grid-cols-2 sm:divide-y-0 lg:grid-cols-4 lg:divide-x">
            <div className="px-5 py-4">
              <p className={TYPE.metaLabel}>Available Video Editors</p>
              <p className="mt-1 text-xl font-bold tabular-nums text-emerald-700">
                {availableEditors.length}{' '}
                <span className="text-sm font-medium text-slate-500">
                  of {videoEditors.length} editors
                </span>
              </p>
              <p className="mt-0.5 truncate text-xs text-slate-500">
                {availableEditors.length > 0
                  ? availableEditors.slice(0, 3).map(m => m.fullName.split(' ')[0]).join(', ') +
                    (availableEditors.length > 3 ? ` +${availableEditors.length - 3} more` : '')
                  : lightestEditor
                    ? `Lightest: ${lightestEditor.fullName.split(' ')[0]} (${lightestEditor.editorRemainingVideos} videos left)`
                    : 'No video editors configured'}
              </p>
            </div>

            <div className="px-5 py-4 sm:border-l sm:border-slate-200/80 lg:border-l-0">
              <p className={TYPE.metaLabel}>Ongoing Projects</p>
              <p className="mt-1 text-xl font-bold tabular-nums text-slate-900">
                {totalOngoingProjects}
              </p>
              <p
                className={cn(
                  'mt-0.5 text-xs',
                  totalBehindTerm > 0 ? 'font-semibold text-amber-700' : 'text-slate-500',
                )}
              >
                {totalBehindTerm > 0
                  ? `${totalBehindTerm} carry-over behind active term`
                  : `Scope: ${scopeName}`}
              </p>
            </div>

            <div className="px-5 py-4 sm:border-t sm:border-slate-200/80 lg:border-t-0">
              <p className={TYPE.metaLabel}>
                {totalActiveDeliverables > 0 ? 'Active Items Left' : 'Active Videos Left'}
              </p>
              <p className="mt-1 text-xl font-bold tabular-nums text-slate-900">
                {totalActiveVideos + totalActiveDeliverables}
              </p>
              <p className="mt-0.5 text-xs text-slate-500">
                {totalActiveDeliverables > 0
                  ? `${totalActiveVideos} videos · ${totalActiveDeliverables} deliverables`
                  : 'Unfinished videos across ongoing projects'}
              </p>
            </div>

            <div className="px-5 py-4 sm:border-l sm:border-t sm:border-slate-200/80 lg:border-l-0 lg:border-t-0">
              <p className={TYPE.metaLabel}>Review &amp; Revisions</p>
              <p className="mt-1 text-xl font-bold tabular-nums text-slate-900">
                {totalRevisionsGlobal}{' '}
                <span className="text-sm font-medium text-slate-500">revisions</span>
              </p>
              <p className="mt-0.5 text-xs text-slate-500">
                {totalInReviewGlobal} waiting on client approval
              </p>
            </div>
          </div>
        </section>

        {/* Interactive Capacity Board */}
        <WorkloadList members={members} scopeName={scopeName} isAdmin={isAdmin} />
      </div>
    </div>
  );
}
