// src/app/workload/page.tsx
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { getYearScope, outOfYearTerm } from '@/lib/academic-year';
import { daysUntil, deadlineFor } from '@/lib/dates';
import { isProjectOngoing, type MetricProject } from '@/lib/reports/metrics';
import { MAIN_EDITOR_ROLE } from '@/lib/constants';
import { normalizeCategory } from '@/lib/project-categories';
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
};

type RawProject = {
  id: number;
  course_name: string;
  status: string | null;
  due_date: string | null;
  term_id: number | null;
  project_category: string | null;
  requester_name: string | null;
  faculties: { name: string } | { name: string }[] | null;
  lecturers: { name: string } | { name: string }[] | null;
  videos: RawVideo[] | null;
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

  const [{ data: { user } }, profilesRes, projectsRes, yearScope] = await Promise.all([
    supabase.auth.getUser(),
    supabase
      .from('profiles')
      .select('id, full_name, role, default_project_role, is_active')
      .order('full_name'),
    supabase
      .from('projects')
      .select(`
        id,
        course_name,
        status,
        due_date,
        term_id,
        project_category,
        requester_name,
        faculties ( name ),
        lecturers ( name ),
        videos ( id, title, status, due_date, main_editor_id, revision_notes ),
        project_assignments ( id, profile_id, role, created_at ),
        feedback_submission ( submitted_at )
      `)
      .order('due_date', { ascending: true }),
    getYearScope(supabase),
  ]);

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

  const allOngoingProjects = ((projectsRes.data ?? []) as unknown as RawProject[]).filter(p => {
    if (!isProjectOngoing(p as unknown as MetricProject)) return false;
    if (scopedTermIds && !scopedTermIds.has(Number(p.term_id))) return false;
    return true;
  });

  const currentProfile = rawProfiles.find(p => p.id === user.id);
  const isAdmin = currentProfile?.role === 'Admin';

  // Only active staff with an approved role appear on the capacity board
  const activeProfiles = rawProfiles.filter(
    p => Boolean(p.role) && p.is_active !== false,
  );

  // Build per-member workload respecting BOTH project_assignments AND per-video main_editor_id overrides (§8)
  const members: WorkloadMember[] = activeProfiles.map(profile => {
    const memberProjects: WorkloadProjectItem[] = [];
    let editorRemainingVideos = 0;
    let supportRemainingVideos = 0;
    let totalRevisionVideos = 0;
    let totalReviewVideos = 0;
    let overdueProjects = 0;

    for (const proj of allOngoingProjects) {
      const videos = proj.videos ?? [];
      const myAssignments = (proj.project_assignments ?? []).filter(
        a => a.profile_id === profile.id,
      );
      const myEditedActiveVideos = videos.filter(
        v => v.main_editor_id === profile.id && v.status !== 'Done',
      );
      const myEditedAllVideos = videos.filter(v => v.main_editor_id === profile.id);

      if (myAssignments.length === 0 && myEditedActiveVideos.length === 0) {
        continue;
      }

      const roles = Array.from(new Set(myAssignments.map(a => a.role)));
      if (roles.length === 0 && myEditedActiveVideos.length > 0) {
        roles.push('Video Editor (override)');
      }

      const remainingVideos = videos.filter(v => v.status !== 'Done');
      const doneVideos = videos.length - remainingVideos.length;
      const revisionCount = videos.filter(
        v => v.status === 'Video Editing' && Boolean(v.revision_notes),
      ).length;
      const reviewCount = videos.filter(v => v.status === 'Review').length;

      // Determine the tightest upcoming/overdue deadline across unfinished videos or project due_date (§11)
      let effectiveDue: string | null = proj.due_date;
      let minDaysLeft: number | null = daysUntil(proj.due_date);
      if (remainingVideos.length > 0) {
        for (const v of remainingVideos) {
          const dl = deadlineFor(v, proj);
          const d = daysUntil(dl);
          if (d != null && (minDaysLeft == null || d < minDaysLeft)) {
            minDaysLeft = d;
            effectiveDue = dl;
          }
        }
      }

      const isOverdue = minDaysLeft != null && minDaysLeft < 0;
      if (isOverdue) overdueProjects++;

      // Separate direct editing load (`main_editor_id`) from project-role load (§8 / §16)
      const isDirectEditor = myEditedActiveVideos.length > 0;
      const hasNonEditorRole = roles.some(
        r => r !== MAIN_EDITOR_ROLE && r !== 'Video Editor (override)',
      );
      if (isDirectEditor) {
        editorRemainingVideos += myEditedActiveVideos.length;
      }
      if (hasNonEditorRole) {
        supportRemainingVideos += remainingVideos.length;
      } else if (!isDirectEditor && roles.includes(MAIN_EDITOR_ROLE)) {
        // Assigned Main Editor on a project whose videos aren't individually seeded yet
        editorRemainingVideos += remainingVideos.length;
      }

      totalRevisionVideos += revisionCount;
      totalReviewVideos += reviewCount;

      const facultyObj = Array.isArray(proj.faculties) ? proj.faculties[0] : proj.faculties;
      const lecturerObj = Array.isArray(proj.lecturers) ? proj.lecturers[0] : proj.lecturers;

      memberProjects.push({
        projectId: proj.id,
        courseName: proj.course_name,
        category: normalizeCategory(proj.project_category),
        roles,
        subtitle: lecturerObj?.name || proj.requester_name || facultyObj?.name || null,
        effectiveDueDate: effectiveDue,
        daysLeft: minDaysLeft,
        outOfYearTerm: usingDefaultScope ? outOfYearTerm(proj, yearScope) : null,
        totalVideos: videos.length,
        doneVideos,
        remainingVideos: remainingVideos.length,
        myEditedRemaining: myEditedActiveVideos.length,
        myEditedTotal: myEditedAllVideos.length,
        revisionCount,
        reviewCount,
        videos: videos.map(v => ({
          id: v.id,
          title: v.title,
          status: v.status,
          isMine: v.main_editor_id === profile.id,
          hasRevision: v.status === 'Video Editing' && Boolean(v.revision_notes),
        })),
      });
    }

    // Sort projects inside each person's card by urgency (overdue / soonest deadline first)
    memberProjects.sort((a, b) => {
      const da = a.daysLeft ?? 99999;
      const db = b.daysLeft ?? 99999;
      return da - db || a.courseName.localeCompare(b.courseName);
    });

    const totalRemainingVideos = memberProjects.reduce((s, p) => s + p.remainingVideos, 0);
    const loadScore =
      editorRemainingVideos * 1.5 +
      memberProjects.length * 3 +
      (supportRemainingVideos > 0 ? Math.min(supportRemainingVideos, 20) * 0.4 : 0);

    const isVideoEditor =
      profile.role === 'Digital Content Specialist' && !profile.default_project_role;

    const loadTier: WorkloadMember['loadTier'] =
      memberProjects.length === 0
        ? 'available'
        : editorRemainingVideos >= 15 || memberProjects.length >= 6 || overdueProjects >= 2
          ? 'heavy'
          : 'active';

    return {
      id: profile.id,
      fullName: profile.full_name,
      role: profile.role || 'Digital Content Specialist',
      defaultSpecialty: profile.default_project_role ?? null,
      isVideoEditor,
      loadTier,
      loadScore,
      ongoingCount: memberProjects.length,
      editorRemainingVideos,
      supportRemainingVideos,
      totalRemainingVideos,
      revisionVideos: totalRevisionVideos,
      reviewVideos: totalReviewVideos,
      overdueProjects,
      projects: memberProjects,
    };
  });

  // Global capacity strip totals (unique projects & videos — never double-counted across roles!)
  const totalOngoingProjects = allOngoingProjects.length;
  const totalBehindTerm = usingDefaultScope
    ? allOngoingProjects.filter(p => outOfYearTerm(p, yearScope)?.direction === 'behind').length
    : 0;
  const totalActiveVideos = allOngoingProjects.reduce(
    (sum, p) => sum + (p.videos ?? []).filter(v => v.status !== 'Done').length,
    0,
  );
  const totalRevisionsGlobal = allOngoingProjects.reduce(
    (sum, p) =>
      sum +
      (p.videos ?? []).filter(v => v.status === 'Video Editing' && Boolean(v.revision_notes))
        .length,
    0,
  );
  const totalInReviewGlobal = allOngoingProjects.reduce(
    (sum, p) => sum + (p.videos ?? []).filter(v => v.status === 'Review').length,
    0,
  );
  // Availability tracks Video Editors specifically: DCS staff without a dedicated
  // non-editing specialty (`Sound Engineer`, `Graphic Designer`, etc.)
  const videoEditors = members.filter(m => m.isVideoEditor);
  const availableEditors = videoEditors.filter(m => m.ongoingCount === 0);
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
    <div className="min-h-full bg-slate-100/90">
      <div className="mx-auto w-full max-w-[1440px] space-y-6 px-5 py-6 sm:px-10 sm:py-8">
        {/* Header */}
        <header className="flex flex-wrap items-end justify-between gap-4 border-b border-slate-200/90 pb-5">
          <div>
            <h1 className={TYPE.pageTitle}>Team Workload</h1>
            <p className={cn('mt-1.5', TYPE.pageSubtitle)}>
              Live capacity across active staff — who has room for new work, and where active
              videos or deadlines are stacked.
            </p>
          </div>

          {yearScope.years.length > 0 && (
            <nav
              aria-label="Academic year scope"
              className="flex flex-wrap items-center gap-1 rounded-xl border border-slate-200/90 bg-white p-1 shadow-2xs"
            >
              {yearOptions.map(option => (
                <Link
                  key={option.key}
                  href={option.href}
                  className={cn(
                    'rounded-lg px-3 py-1.5 text-xs font-semibold transition-all sm:text-sm',
                    option.current
                      ? 'bg-[var(--brand-soft)] text-[color:var(--brand-ink)] ring-1 ring-[var(--brand-border)]'
                      : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900',
                  )}
                >
                  {option.label}
                </Link>
              ))}
            </nav>
          )}
        </header>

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
              <p className={TYPE.metaLabel}>Active Videos Left</p>
              <p className="mt-1 text-xl font-bold tabular-nums text-slate-900">
                {totalActiveVideos}
              </p>
              <p className="mt-0.5 text-xs text-slate-500">
                Unfinished videos across ongoing projects
              </p>
            </div>

            <div className="px-5 py-4 sm:border-l sm:border-t sm:border-slate-200/80 lg:border-l-0 lg:border-t-0">
              <p className={TYPE.metaLabel}>Review &amp; Revisions</p>
              <p className="mt-1 text-xl font-bold tabular-nums text-slate-900">
                {totalRevisionsGlobal}{' '}
                <span className="text-sm font-medium text-slate-500">revisions</span>
              </p>
              <p className="mt-0.5 text-xs text-slate-500">
                {totalInReviewGlobal} waiting on lecturer approval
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
