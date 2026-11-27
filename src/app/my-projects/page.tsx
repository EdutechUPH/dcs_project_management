// src/app/my-projects/page.tsx
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { FileBarChart2, Plus } from 'lucide-react';
import { createClient } from '@/lib/supabase/server';
import {
  fromEarlierYear,
  getYearScope,
  inActiveYear,
  outOfYearTerm,
} from '@/lib/academic-year';
import { daysUntil, deadlineFor } from '@/lib/dates';
import {
  isProjectCompleted,
  isProjectOngoing,
  isProjectParked,
  type MetricProject,
} from '@/lib/reports/metrics';
import { roleTheme } from '@/lib/roles';
import { type Project } from '@/lib/types';
import { BRAND_BUTTON_CLASS, TYPE } from '@/components/projects/FormPrimitives';
import { cn } from '@/lib/utils';
import MyProjectsWorkspace, {
  type AttentionDeadlineItem,
  type AttentionRevisionItem,
  type ViewAsOption,
} from './MyProjectsWorkspace';

export const revalidate = 0;

type RawProfile = {
  id: string;
  full_name: string;
  role: string | null;
  is_active?: boolean | null;
};

export default async function MyProjectsPage({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | undefined }>;
}) {
  const supabase = await createClient();
  const resolved = await searchParams;

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    redirect('/login');
  }

  // Fetch profiles (with graceful pre-migration fallback) and year scope in parallel
  const [profilesRes, yearScope] = await Promise.all([
    supabase
      .from('profiles')
      .select('id, full_name, role, is_active')
      .order('full_name'),
    getYearScope(supabase),
  ]);

  const rawProfiles: RawProfile[] =
    profilesRes.error?.code === '42703'
      ? ((
          await supabase.from('profiles').select('id, full_name, role').order('full_name')
        ).data ?? [])
      : ((profilesRes.data ?? []) as RawProfile[]);

  const currentProfile = rawProfiles.find(p => p.id === user.id) ?? {
    id: user.id,
    full_name: 'You',
    role: null,
  };
  const isAdmin = currentProfile.role === 'Admin';

  // Admin-only "View as Team Member" (`?as=<profile_id>`). Strictly ignored for non-Admins.
  const requestedAs = isAdmin ? resolved.as ?? null : null;
  const targetProfile =
    (requestedAs ? rawProfiles.find(p => p.id === requestedAs && Boolean(p.role)) : null) ??
    currentProfile;
  const targetId = targetProfile.id;
  const viewingOther = targetId !== user.id;

  const viewAsOptions: ViewAsOption[] = isAdmin
    ? rawProfiles
        .filter(p => Boolean(p.role) && p.is_active !== false)
        .map(p => ({
          id: p.id,
          fullName: p.full_name,
          role: p.role || 'Digital Content Specialist',
          isSelf: p.id === user.id,
        }))
    : [];

  // Fetch projects via BOTH `project_assignments` AND per-video `videos.main_editor_id` overrides (§3 / §8)
  const [assignmentsRes, editedVideosRes] = await Promise.all([
    supabase
      .from('project_assignments')
      .select('project_id, role')
      .eq('profile_id', targetId),
    supabase.from('videos').select('project_id').eq('main_editor_id', targetId),
  ]);

  if (assignmentsRes.error || editedVideosRes.error) {
    console.error('My Projects lookup error:', assignmentsRes.error, editedVideosRes.error);
    return (
      <div className="min-h-full bg-slate-100/90 p-8">
        <div className="mx-auto max-w-3xl rounded-2xl border border-red-200 bg-red-50 p-6 text-sm text-red-800">
          Could not load projects right now. Please refresh or try again.
        </div>
      </div>
    );
  }

  const rolesByProjectId: Record<number, string[]> = {};
  const projectIdSet = new Set<number>();

  for (const a of assignmentsRes.data ?? []) {
    if (typeof a.project_id === 'number') {
      projectIdSet.add(a.project_id);
      const list = rolesByProjectId[a.project_id] ?? [];
      if (!list.includes(a.role)) list.push(a.role);
      rolesByProjectId[a.project_id] = list;
    }
  }
  for (const v of editedVideosRes.data ?? []) {
    if (typeof v.project_id === 'number') {
      projectIdSet.add(v.project_id);
      if (!rolesByProjectId[v.project_id] || rolesByProjectId[v.project_id].length === 0) {
        rolesByProjectId[v.project_id] = ['Video Editor (override)'];
      }
    }
  }

  const projectIds = [...projectIdSet];

  const projectsRes =
    projectIds.length > 0
      ? await supabase
          .from('projects')
          .select(`
            *, created_at, due_date,
            lecturers(name),
            faculties(name),
            prodi(name),
            terms(name),
            videos(*, profiles(full_name)),
            project_assignments(*, profiles(full_name)),
            feedback_submission(submitted_at)
          `)
          .in('id', projectIds)
          .order('due_date', { ascending: true })
      : { data: [], error: null };

  if (projectsRes.error) {
    console.error('My Projects fetch error:', projectsRes.error);
    return (
      <div className="min-h-full bg-slate-100/90 p-8">
        <div className="mx-auto max-w-3xl rounded-2xl border border-red-200 bg-red-50 p-6 text-sm text-red-800">
          Could not load project details right now. Please refresh or try again.
        </div>
      </div>
    );
  }

  // --- ACADEMIC YEAR SCOPE (matching Dashboard §13) ---
  // Default view: ALL unfinished work (Ongoing & Pending) stays visible with OutOfYearPill;
  // Completed work scopes to the active academic year. Picking a specific year narrows all tabs.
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

  const rawProjects = (projectsRes.data ?? []) as unknown as Project[];

  const enrichedProjects: Project[] = rawProjects
    .filter(p => {
      if (scopedTermIds) {
        return scopedTermIds.has(Number(p.term_id));
      }
      if (usingDefaultScope && isProjectCompleted(p as unknown as MetricProject)) {
        return inActiveYear(p, yearScope);
      }
      return true;
    })
    .map(p => ({
      ...p,
      outOfYearTerm: usingDefaultScope ? outOfYearTerm(p, yearScope) : null,
    }));

  const ongoingProjects = enrichedProjects.filter(p =>
    isProjectOngoing(p as unknown as MetricProject),
  );
  const pendingProjects = enrichedProjects.filter(p =>
    isProjectParked(p as unknown as MetricProject),
  );
  const completedProjects = enrichedProjects.filter(p =>
    isProjectCompleted(p as unknown as MetricProject),
  );

  // Personal KPI figures & "Needs Attention" lists
  const behindTermCount = usingDefaultScope
    ? ongoingProjects.filter(p => fromEarlierYear(p, yearScope)).length
    : 0;

  let myDirectActiveVideos = 0;
  let allOngoingVideosLeft = 0;
  const revisionItems: AttentionRevisionItem[] = [];
  const urgentDeadlines: AttentionDeadlineItem[] = [];

  for (const proj of ongoingProjects) {
    const videos = proj.videos ?? [];
    const remaining = videos.filter(v => v.status !== 'Done');
    allOngoingVideosLeft += remaining.length;

    const myRemaining = remaining.filter(v => v.main_editor_id === targetId);
    myDirectActiveVideos += myRemaining.length;

    for (const v of videos) {
      if (v.status === 'Video Editing' && v.revision_notes) {
        revisionItems.push({
          projectId: proj.id,
          courseName: proj.course_name,
          videoId: v.id,
          videoTitle: v.title,
          notes: v.revision_notes,
          isDirectEditor: v.main_editor_id === targetId,
        });
      }
    }

    // Tightest deadline across unfinished videos or project due_date (§11)
    let effectiveDue: string | null = proj.due_date;
    let minDays: number | null = daysUntil(proj.due_date);
    for (const v of remaining) {
      const dl = deadlineFor(v, proj);
      const d = daysUntil(dl);
      if (d != null && (minDays == null || d < minDays)) {
        minDays = d;
        effectiveDue = dl;
      }
    }
    if (effectiveDue && minDays != null && minDays <= 7) {
      urgentDeadlines.push({
        projectId: proj.id,
        courseName: proj.course_name,
        dueDate: effectiveDue,
        daysLeft: minDays,
        remainingVideos: remaining.length,
      });
    }
  }

  // Prioritize revisions on videos directly edited by this person first
  revisionItems.sort((a, b) => Number(b.isDirectEditor) - Number(a.isDirectEditor));
  urgentDeadlines.sort((a, b) => a.daysLeft - b.daysLeft);

  const overdueCount = urgentDeadlines.filter(d => d.daysLeft < 0).length;
  const completedVideosCount = completedProjects.reduce(
    (sum, p) => sum + (p.videos ?? []).filter(v => v.status === 'Done').length,
    0,
  );

  const scopeName = showingAllYears
    ? 'All years'
    : pickedYear?.name ?? yearScope.active?.name ?? 'All years';

  const buildYearHref = (yearVal: string | null) => {
    const params = new URLSearchParams();
    if (yearVal) params.set('year', yearVal);
    if (viewingOther) params.set('as', targetId);
    const qs = params.toString();
    return qs ? `/my-projects?${qs}` : '/my-projects';
  };

  const yearOptions = [
    ...yearScope.years.map(y => ({
      key: String(y.id),
      label: y.is_active ? `${y.name} (active)` : y.name,
      href: buildYearHref(y.is_active ? null : String(y.id)),
      current: y.is_active ? requestedYear == null : requestedYear === String(y.id),
    })),
    {
      key: 'all',
      label: 'All years',
      href: buildYearHref('all'),
      current: showingAllYears,
    },
  ];

  const theme = roleTheme(targetProfile.role);

  return (
    <div className="min-h-full bg-slate-100/90">
      <div className="mx-auto w-full max-w-[1440px] space-y-6 px-5 py-6 sm:px-10 sm:py-8">
        {/* Header */}
        <header className="flex flex-wrap items-end justify-between gap-4 border-b border-slate-200/90 pb-5">
          <div>
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className={TYPE.pageTitle}>
                {viewingOther ? `${targetProfile.full_name}’s Projects` : 'My Projects'}
              </h1>
              {targetProfile.role && (
                <span
                  className={cn(
                    'rounded-full border px-2.5 py-0.5 text-xs font-semibold',
                    theme.headingClass,
                  )}
                >
                  {targetProfile.role}
                </span>
              )}
            </div>
            <p className={cn('mt-1.5', TYPE.pageSubtitle)}>
              {viewingOther
                ? `Personal workspace queue for ${targetProfile.full_name} (including per-video editor assignments).`
                : 'Your assigned projects, per-video edits, pending revisions, and upcoming deadlines.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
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

            <Link
              href={`/reports?member=${targetId}`}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-semibold text-slate-700 shadow-2xs transition-colors hover:border-[var(--brand-border)] hover:bg-[var(--brand-soft)] hover:text-[color:var(--brand-ink)]"
            >
              <FileBarChart2 className="h-4 w-4" />
              {viewingOther ? 'Member Report' : 'My Report'}
            </Link>

            <Link
              href="/projects/new"
              className={cn(BRAND_BUTTON_CLASS, 'px-4 py-2 text-sm')}
            >
              <Plus className="h-4 w-4" />
              New Project
            </Link>
          </div>
        </header>

        {/* 4-Column Personal KPI Snapshot Strip */}
        <section className="overflow-hidden rounded-2xl border border-slate-300/80 bg-white shadow-sm">
          <div className="grid grid-cols-1 divide-y divide-slate-200/80 sm:grid-cols-2 sm:divide-y-0 lg:grid-cols-4 lg:divide-x">
            <div className="px-5 py-4">
              <p className={TYPE.metaLabel}>Ongoing Projects</p>
              <p className="mt-1 text-xl font-bold tabular-nums text-slate-900">
                {ongoingProjects.length}
              </p>
              <p
                className={cn(
                  'mt-0.5 text-xs',
                  behindTermCount > 0 ? 'font-semibold text-amber-700' : 'text-slate-500',
                )}
              >
                {behindTermCount > 0
                  ? `${behindTermCount} carry-over behind active term`
                  : pendingProjects.length > 0
                    ? `${pendingProjects.length} parked / pending`
                    : 'All on current schedule'}
              </p>
            </div>

            <div className="px-5 py-4 sm:border-l sm:border-slate-200/80 lg:border-l-0">
              <p className={TYPE.metaLabel}>
                {myDirectActiveVideos > 0 ? 'My Videos Editing' : 'Active Videos Left'}
              </p>
              <p className="mt-1 text-xl font-bold tabular-nums text-slate-900">
                {myDirectActiveVideos > 0 ? myDirectActiveVideos : allOngoingVideosLeft}
              </p>
              <p className="mt-0.5 text-xs text-slate-500">
                {myDirectActiveVideos > 0
                  ? `${allOngoingVideosLeft} total unfinished across assigned projects`
                  : 'Unfinished videos across assigned projects'}
              </p>
            </div>

            <div className="px-5 py-4 sm:border-t sm:border-slate-200/80 lg:border-t-0">
              <p className={TYPE.metaLabel}>Action Needed</p>
              <p
                className={cn(
                  'mt-1 text-xl font-bold tabular-nums',
                  revisionItems.length > 0 || overdueCount > 0
                    ? 'text-amber-700'
                    : 'text-emerald-700',
                )}
              >
                {revisionItems.length + overdueCount}
              </p>
              <p className="mt-0.5 text-xs text-slate-500">
                {revisionItems.length} revisions · {overdueCount} overdue
              </p>
            </div>

            <div className="px-5 py-4 sm:border-l sm:border-t sm:border-slate-200/80 lg:border-l-0 lg:border-t-0">
              <p className={TYPE.metaLabel}>Completed ({scopeName})</p>
              <p className="mt-1 text-xl font-bold tabular-nums text-emerald-700">
                {completedProjects.length}{' '}
                <span className="text-sm font-medium text-slate-500">
                  {completedProjects.length === 1 ? 'project' : 'projects'}
                </span>
              </p>
              <p className="mt-0.5 text-xs text-slate-500">
                {completedVideosCount} videos approved
              </p>
            </div>
          </div>
        </section>

        {/* Interactive Workspace */}
        <MyProjectsWorkspace
          isAdmin={isAdmin}
          viewingOther={viewingOther}
          targetName={targetProfile.full_name}
          targetId={targetId}
          selfId={user.id}
          viewAsOptions={viewAsOptions}
          currentYearParam={requestedYear}
          ongoingProjects={ongoingProjects}
          pendingProjects={pendingProjects}
          completedProjects={completedProjects}
          rolesByProjectId={rolesByProjectId}
          revisionItems={revisionItems}
          urgentDeadlines={urgentDeadlines}
        />
      </div>
    </div>
  );
}
