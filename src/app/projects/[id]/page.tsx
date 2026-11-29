// src/app/projects/[id]/page.tsx
import { createClient } from '@/lib/supabase/server';
import { getYearScope } from '@/lib/academic-year';
import { notFound } from 'next/navigation';
import Link from 'next/link';
import {
  ArrowLeft,
  Calendar,
  CheckCircle2,
  Clapperboard,
  Clock,
  ExternalLink,
  Film,
  MessageSquare,
  Star,
} from 'lucide-react';
import EditProjectDetails from './EditProjectDetails';
import VideoList from './VideoList';
import DeliverableList from './DeliverableList';
import AssignedTeam from './AssignedTeam';
import FeedbackManager from './FeedbackManager';
import { StatusBadge } from '@/components/insight/StatusBadge';
import { TYPE } from '@/components/projects/FormPrimitives';
import {
  DEFAULT_DESIGN_TYPES,
  DEFAULT_UNIVERSITY_UNITS,
  getCategoryConfig,
  normalizeCategory,
  normalizeWorkScope,
  sortDesignTypes,
} from '@/lib/project-categories';
import { deadlineLabel, deadlineTone, formatDate, formatDateShort, projectDeadlineState } from '@/lib/dates';
import { isProjectCompleted, type MetricProject } from '@/lib/reports/metrics';
import { cn } from '@/lib/utils';
import { cleanEmail, cleanText } from '@/lib/normalize';
import {
  type LecturerDirectoryItem,
  type Project as ProjectType,
  type ProjectDeliverable,
  type Video,
} from '@/lib/types';

export const revalidate = 0;

export default async function ProjectDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ [key: string]: string | undefined }>;
}) {
  const supabase = await createClient();
  const [{ id }, resolvedSearch] = await Promise.all([params, searchParams]);
  const projectId = id;
  const initialFilterMine = resolvedSearch.mine === '1';

  if (!projectId || projectId === 'undefined' || isNaN(Number(projectId))) {
    console.error('Invalid Project ID:', projectId);
    notFound();
  }

  const projectPromise = supabase
    .from('projects')
    .select(`
      *, 
      lecturers(name), 
      terms(name), 
      faculties(name),
      prodi(name, faculties(name)), 
      videos(*), 
      project_assignments(*, profiles(*)), 
      feedback_submission(*)
    `)
    .eq('id', projectId)
    .order('created_at', { foreignTable: 'videos', ascending: true })
    .single();

  const profilesPromise = supabase.from('profiles').select('*').order('full_name');
  const yearScopePromise = getYearScope(supabase);
  const facultiesPromise = supabase.from('faculties').select('*').order('name');
  const prodiPromise = supabase.from('prodi').select('*').order('name');
  const designTypesPromise = supabase.from('design_types').select('id, name').order('name');
  const universityUnitsPromise = supabase.from('university_units').select('id, name').order('name');
  const lecturersPromise = supabase
    .from('lecturers')
    .select(
      'id, name, email, is_active, lecturer_faculty_join(faculty_id, faculties(name, short_name)), lecturer_unit_join(university_unit_id, university_units(name))',
    )
    .order('name');

  // Only active projects contribute to active-video counts in the assignment dropdown,
  // avoiding a full historical scan of completed/parked projects and a duplicate profiles query.
  const activeWorkloadPromise = supabase
    .from('projects')
    .select('status, project_assignments(profile_id), videos(status)')
    .or('status.is.null,status.not.in.(Done,Pending,Cancelled)');

  const dueDateChangesPromise = supabase
    .from('due_date_changes')
    .select('id', { count: 'exact', head: true })
    .eq('project_id', projectId);

  const deliverablesPromise = supabase
    .from('project_deliverables')
    .select('*')
    .eq('project_id', projectId)
    .order('position', { ascending: true })
    .order('id', { ascending: true });

  const [
    { data: { user } },
    { data: project, error },
    { data: profiles },
    yearScope,
    { data: faculties },
    { data: prodi },
    designTypesRes,
    universityUnitsRes,
    lecturersRes,
    { data: activeProjectsData },
    dueDateChangesRes,
    deliverablesRes,
  ] = await Promise.all([
    supabase.auth.getUser(),
    projectPromise,
    profilesPromise,
    yearScopePromise,
    facultiesPromise,
    prodiPromise,
    designTypesPromise,
    universityUnitsPromise,
    lecturersPromise,
    activeWorkloadPromise,
    dueDateChangesPromise,
    deliverablesPromise,
  ]);

  const rescheduleCount = !dueDateChangesRes.error ? (dueDateChangesRes.count ?? 0) : 0;
  const deliverablesTableAvailable = !deliverablesRes.error;
  const deliverables: ProjectDeliverable[] = deliverablesTableAvailable
    ? ((deliverablesRes.data ?? []) as ProjectDeliverable[])
    : [];

  const rawTerms =
    yearScope.terms.length > 0
      ? yearScope.terms
      : (await supabase.from('terms').select('id, name').order('name')).data?.map(t => ({
          ...t,
          academic_year_id: null,
        })) ?? [];

  const yearById = new Map(yearScope.years.map(y => [y.id, y]));
  const terms = rawTerms
    .map(term => {
      const year = term.academic_year_id != null ? yearById.get(term.academic_year_id) : undefined;
      return {
        id: term.id,
        name: term.name,
        yearName: year?.name ?? null,
        isActiveYear: Boolean(year?.is_active),
        yearOrder: year ? (year.is_active ? -1 : 1000 - Number(year.code)) : 9999,
      };
    })
    .sort((a, b) => a.yearOrder - b.yearOrder || a.name.localeCompare(b.name));

  const designTypes: string[] =
    designTypesRes.error || !designTypesRes.data || designTypesRes.data.length === 0
      ? [...DEFAULT_DESIGN_TYPES]
      : sortDesignTypes(designTypesRes.data.map(d => d.name));

  const universityUnitOptions: { id: number; name: string }[] =
    !universityUnitsRes.error && universityUnitsRes.data ? universityUnitsRes.data : [];

  const universityUnits: string[] =
    universityUnitOptions.length > 0
      ? universityUnitOptions.map(u => u.name)
      : [...DEFAULT_UNIVERSITY_UNITS];

  type RawLecturerRow = {
    id: number;
    name: string;
    email: string | null;
    is_active?: boolean | null;
    lecturer_faculty_join?: {
      faculty_id: number;
      faculties: { name: string; short_name?: string | null } | null;
    }[] | null;
    lecturer_unit_join?: {
      university_unit_id: number;
      university_units: { name: string } | null;
    }[] | null;
  };
  const rawLecturers: RawLecturerRow[] = lecturersRes.error
    ? (await (async () => {
        const withActive = await supabase
          .from('lecturers')
          .select('id, name, email, is_active, lecturer_faculty_join(faculty_id, faculties(name, short_name))')
          .order('name');
        if (!withActive.error) {
          return (withActive.data as unknown as RawLecturerRow[] | null) ?? [];
        }
        const basic = await supabase
          .from('lecturers')
          .select('id, name, email, lecturer_faculty_join(faculty_id, faculties(name, short_name))')
          .order('name');
        return (basic.data as unknown as RawLecturerRow[] | null) ?? [];
      })())
    : ((lecturersRes.data ?? []) as unknown as RawLecturerRow[]);

  const allLecturers: LecturerDirectoryItem[] = rawLecturers.map(row => {
    const facultyJoins = row.lecturer_faculty_join ?? [];
    const unitJoins = row.lecturer_unit_join ?? [];
    return {
      id: row.id,
      name: cleanText(row.name),
      email: cleanEmail(row.email),
      is_active: row.is_active ?? true,
      faculty_ids: facultyJoins.map(j => j.faculty_id).filter(n => Number.isFinite(n)),
      faculty_names: facultyJoins
        .map(j => j.faculties?.short_name || j.faculties?.name)
        .filter((s): s is string => Boolean(s)),
      unit_ids: unitJoins.map(j => j.university_unit_id).filter(n => Number.isFinite(n)),
      unit_names: unitJoins
        .map(j => j.university_units?.name)
        .filter((s): s is string => Boolean(s)),
    };
  });

  const userProfile = user ? profiles?.find(p => p.id === user.id) ?? null : null;

  const activeVideosByProfile = new Map<string, number>();
  for (const proj of (activeProjectsData ?? []) as {
    status: string | null;
    project_assignments: { profile_id: string }[] | null;
    videos: { status: string }[] | null;
  }[]) {
    if (['Done', 'Pending', 'Cancelled'].includes(proj.status || 'Active')) continue;
    const activeVideos = (proj.videos ?? []).filter(v => v.status !== 'Done').length;
    if (activeVideos === 0) continue;
    for (const assignment of proj.project_assignments ?? []) {
      activeVideosByProfile.set(
        assignment.profile_id,
        (activeVideosByProfile.get(assignment.profile_id) ?? 0) + activeVideos,
      );
    }
  }

  const workloadData = (profiles ?? []).map(p => ({
    member_name: p.full_name,
    active_videos: activeVideosByProfile.get(p.id) ?? 0,
  }));

  if (error || !project) {
    console.error('Error fetching project details:', error);
    notFound();
  }

  const masterLists = {
    terms: terms || [],
    faculties: faculties || [],
    prodi: prodi || [],
    designTypes,
    universityUnits,
    universityUnitOptions,
    lecturers: allLecturers,
  };

  const feedbackSubmission = Array.isArray(project.feedback_submission)
    ? project.feedback_submission[0] ?? null
    : project.feedback_submission ?? null;

  // Live workspace metrics for the top hero strip
  const videos = (project.videos ?? []) as Video[];
  const totalVideos = videos.length;
  const doneVideos = videos.filter(v => v.status === 'Done').length;
  const totalDeliverables = deliverables.length;
  const doneDeliverables = deliverables.filter(d => d.status === 'Done').length;
  const inReviewVideos = videos.filter(v => v.status === 'Review').length;
  const revisionVideos = videos.filter(
    v => v.status === 'Video Editing' && Boolean(v.revision_notes),
  ).length;
  const totalTrackedItems = totalVideos + totalDeliverables;
  const doneTrackedItems = doneVideos + doneDeliverables;
  const progressPct = totalTrackedItems > 0 ? Math.round((doneTrackedItems / totalTrackedItems) * 100) : 0;

  const completed = isProjectCompleted(project as unknown as MetricProject);
  const deadlineState = projectDeadlineState(
    {
      status: project.status,
      due_date: project.due_date,
      videos,
      project_deliverables: deliverables,
    },
    { isCompleted: completed },
  );
  const dueTone = deadlineTone(deadlineState.daysLeft);

  const category = normalizeCategory(project.project_category);
  const categoryCfg = getCategoryConfig(category);
  const workScope = normalizeWorkScope(project.work_scope, project.project_type);

  const NON_VIDEO_SERVICES = new Set([
    'Graphic Design',
    'Materials Preparation',
    'Event Documentation',
    'Copywriting',
    'Presenting',
    'Live Streaming',
  ]);
  const showDeliverablesSection =
    deliverables.length > 0 ||
    workScope.some(s => NON_VIDEO_SERVICES.has(s)) ||
    ['Graphic Design', 'Workshop', 'Event Documentation', 'Social Media', 'Podcast', 'Other DCS Projects'].includes(category);

  const defaultDeliverableAssigneeId =
    (project.project_assignments ?? []).find((a: { role: string; profile_id?: string; profiles?: { id: string } | null }) =>
      [
        'Graphic Designer',
        'Documenter / Photographer',
        'Live Stream Operator',
        'Presenter / Trainer',
        'Copywriter',
      ].includes(a.role),
    )?.profile_id ?? null;

  const resolvedFacultyName =
    (project as unknown as { faculties?: { name: string } | null }).faculties?.name ??
    project.prodi?.faculties?.name ??
    null;

  const subtitleParts = Array.from(
    new Set(
      [
        project.requester_name,
        project.lecturers?.name,
        project.prodi?.name,
        resolvedFacultyName,
      ].filter(Boolean),
    ),
  );

  const feedbackRating = feedbackSubmission?.rating_final_product
    ? Number(feedbackSubmission.rating_final_product)
    : null;

  return (
    <div className="min-h-full bg-slate-100/90">
      <div className="mx-auto w-full max-w-[1440px] px-5 py-6 sm:px-10 sm:py-8">
        {/* PROJECT WORKSPACE HERO CARD */}
        <header className="mb-7 overflow-hidden rounded-2xl border border-slate-300/80 bg-white shadow-md shadow-slate-900/[0.04]">
          <div className="px-6 py-5 sm:px-7 sm:py-6">
            {/* Top utility row: breadcrumb + pills + folder CTA */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <Link
                href="/"
                className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-500 transition-colors hover:text-slate-900"
              >
                <ArrowLeft className="h-4 w-4" />
                Back to Projects
              </Link>

              <div className="flex flex-wrap items-center gap-2">
                <StatusBadge status={project.status || 'Active'} />
                <span
                  className={cn(
                    'inline-flex items-center gap-1.5 rounded-full border px-3 py-0.5 text-xs font-semibold',
                    categoryCfg.badgeClass,
                  )}
                >
                  <Clapperboard className="h-3 w-3" />
                  {categoryCfg.label}
                </span>
                {project.terms?.name && (
                  <span className="rounded-full border border-slate-200 bg-slate-100 px-3 py-0.5 text-xs font-semibold text-slate-700">
                    Term {project.terms.name}
                  </span>
                )}
                {project.project_folder_url && (
                  <a
                    href={project.project_folder_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1 text-xs font-semibold text-slate-700 shadow-2xs transition-colors hover:border-[var(--brand-border)] hover:bg-[var(--brand-soft)] hover:text-[color:var(--brand-ink)]"
                  >
                    Open Folder
                    <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                )}
              </div>
            </div>

            {/* Course / Project title & context */}
            <div className="mt-3.5">
              <h1 className={TYPE.pageTitle}>{project.course_name}</h1>
              {subtitleParts.length > 0 && (
                <p className={cn('mt-1.5', TYPE.pageSubtitle)}>
                  {subtitleParts.join(' · ')}
                </p>
              )}
              {workScope.length > 0 && (
                <div className="mt-3 flex flex-wrap items-center gap-1.5">
                  {workScope.map(service => (
                    <span
                      key={service}
                      className="rounded-full border border-slate-200 bg-slate-100/80 px-2.5 py-0.5 text-xs font-medium text-slate-700"
                    >
                      {service}
                    </span>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* 4-column live snapshot strip */}
          <div className="grid grid-cols-1 divide-y divide-slate-200/80 border-t border-slate-200/80 bg-slate-50/75 sm:grid-cols-2 sm:divide-y-0 lg:grid-cols-4 lg:divide-x">
            {/* 1. Progress */}
            <div className="px-6 py-3.5">
              <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wide text-slate-500">
                <span className="flex items-center gap-1.5">
                  <Film className="h-3.5 w-3.5 text-slate-400" />
                  Progress
                </span>
                {totalTrackedItems > 0 && (
                  <span className="tabular-nums text-slate-700">{progressPct}%</span>
                )}
              </div>
              {totalTrackedItems > 0 ? (
                <>
                  <p className="mt-1 text-sm font-semibold text-slate-900">
                    {totalVideos > 0 && totalDeliverables > 0
                      ? `${doneVideos}/${totalVideos} videos · ${doneDeliverables}/${totalDeliverables} deliverables`
                      : totalVideos > 0
                        ? `${doneVideos} of ${totalVideos} ${totalVideos === 1 ? 'video' : 'videos'} completed`
                        : `${doneDeliverables} of ${totalDeliverables} ${totalDeliverables === 1 ? 'deliverable' : 'deliverables'} completed`}
                  </p>
                  <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-200/90">
                    <div
                      className={cn(
                        'h-full rounded-full transition-all',
                        doneTrackedItems === totalTrackedItems ? 'bg-emerald-500' : 'bg-[var(--brand)]',
                      )}
                      style={{ width: `${progressPct}%` }}
                    />
                  </div>
                </>
              ) : (
                <>
                  <p className="mt-1 text-sm font-semibold text-slate-900">
                    {completed ? 'Completed' : project.status || 'Active'}
                  </p>
                  <p className="mt-0.5 text-xs text-slate-500">
                    Tracked at project level · {workScope.length}{' '}
                    {workScope.length === 1 ? 'service' : 'services'}
                  </p>
                </>
              )}
            </div>

            {/* 2. Deadline (Next Team Due vs Project Target + Reschedule Count) */}
            <div className="px-6 py-3.5 sm:border-l sm:border-slate-200/80 lg:border-l-0">
              <div className="flex items-center justify-between gap-2 text-xs font-semibold uppercase tracking-wide text-slate-500">
                <span className="flex items-center gap-1.5">
                  <Calendar className="h-3.5 w-3.5 text-slate-400" />
                  {deadlineState.isPerItemDeadline ? 'Next Due Date' : 'Deadline'}
                </span>
                {rescheduleCount > 0 && (
                  <span
                    className="rounded-full border border-slate-200 bg-white px-2 py-0.5 text-[10px] font-semibold normal-case tracking-normal text-slate-600"
                    title={`Project due date was moved ${rescheduleCount} ${rescheduleCount === 1 ? 'time' : 'times'}`}
                  >
                    Rescheduled {rescheduleCount}×
                  </span>
                )}
              </div>
              <p className="mt-1 text-sm font-semibold text-slate-900">
                {deadlineState.kind === 'all_items_done'
                  ? 'All items approved'
                  : deadlineState.kind === 'waiting_lecturer'
                    ? `Waiting on lecturer (${deadlineState.reviewCount})`
                    : formatDate(deadlineState.effectiveDueDate ?? project.due_date)}
              </p>
              <p
                className={cn(
                  'mt-0.5 text-xs font-medium',
                  completed || deadlineState.kind === 'all_items_done'
                    ? 'text-emerald-700'
                    : deadlineState.kind === 'waiting_lecturer'
                      ? 'text-blue-700'
                      : dueTone === 'critical'
                        ? 'text-red-600'
                        : dueTone === 'warning'
                          ? 'text-amber-700'
                          : 'text-slate-500',
                )}
              >
                {completed
                  ? 'Project completed'
                  : deadlineState.kind === 'all_items_done'
                    ? `Target ${formatDateShort(project.due_date)} · ready to close`
                    : deadlineState.kind === 'waiting_lecturer'
                      ? `Target ${formatDateShort(project.due_date)} · team queue clear`
                      : deadlineState.kind === 'team_overdue'
                        ? `${deadlineLabel(deadlineState.daysLeft)}${
                            deadlineState.overdueItemCount > 0
                              ? ` (${deadlineState.overdueItemCount} ${deadlineState.overdueItemCount === 1 ? 'item' : 'items'})`
                              : ''
                          }`
                        : deadlineLabel(deadlineState.daysLeft)}
                {deadlineState.isPerItemDeadline && project.due_date && (
                  <span className="font-normal text-slate-500">
                    {' · '}Project: {formatDateShort(project.due_date)}
                  </span>
                )}
                {project.taping_date && (
                  <span className="font-normal text-slate-500">
                    {' · '}
                    {categoryCfg.eventDateLabel}: {formatDate(project.taping_date)}
                  </span>
                )}
              </p>
            </div>

            {/* 3. Review & Revisions */}
            <div className="px-6 py-3.5 sm:border-t sm:border-slate-200/80 lg:border-t-0">
              <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-slate-500">
                <Clock className="h-3.5 w-3.5 text-slate-400" />
                Review Queue
              </div>
              <p className="mt-1 text-sm font-semibold text-slate-900">
                {revisionVideos > 0
                  ? `${revisionVideos} awaiting revision`
                  : inReviewVideos > 0
                    ? `${inReviewVideos} in lecturer review`
                    : 'No pending reviews'}
              </p>
              <p
                className={cn(
                  'mt-0.5 text-xs font-medium',
                  revisionVideos > 0
                    ? 'text-amber-700'
                    : inReviewVideos > 0
                      ? 'text-[color:var(--brand-ink)]'
                      : 'text-slate-500',
                )}
              >
                {revisionVideos > 0
                  ? 'Revisions requested'
                  : inReviewVideos > 0
                    ? 'Waiting on review / approval'
                    : totalVideos > 0 && doneVideos === totalVideos
                      ? 'All videos approved'
                      : totalVideos === 0
                        ? 'No video review queue'
                        : 'In team production'}
              </p>
            </div>

            {/* 4. Lecturer Feedback */}
            <div className="px-6 py-3.5 sm:border-l sm:border-t sm:border-slate-200/80 lg:border-l-0 lg:border-t-0">
              <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-slate-500">
                <MessageSquare className="h-3.5 w-3.5 text-slate-400" />
                Lecturer Feedback
              </div>
              {feedbackSubmission?.submitted_at ? (
                <>
                  <p className="mt-1 flex items-center gap-1.5 text-sm font-semibold text-emerald-700">
                    <CheckCircle2 className="h-4 w-4" />
                    Submitted
                    {feedbackRating != null && (
                      <span className="ml-1 inline-flex items-center gap-0.5 rounded bg-amber-50 px-1.5 py-0.5 text-xs font-semibold text-amber-700 ring-1 ring-amber-200">
                        <Star className="h-3 w-3 fill-amber-400 text-amber-400" />
                        {feedbackRating.toFixed(1)}
                      </span>
                    )}
                  </p>
                  <p className="mt-0.5 text-xs text-slate-500">
                    {formatDate(feedbackSubmission.submitted_at)}
                  </p>
                </>
              ) : feedbackSubmission?.submission_uuid ? (
                <>
                  <p className="mt-1 text-sm font-semibold text-slate-900">Link Active</p>
                  <p className="mt-0.5 text-xs text-slate-500">Awaiting lecturer submission</p>
                </>
              ) : (
                <>
                  <p className="mt-1 text-sm font-semibold text-slate-500">
                    {categoryCfg.showLecturerFeedbackByDefault ? 'Not Requested' : 'Optional'}
                  </p>
                  <p className="mt-0.5 text-xs text-slate-400">
                    {categoryCfg.showLecturerFeedbackByDefault
                      ? 'Generate link when ready'
                      : `Optional for ${categoryCfg.shortLabel}`}
                  </p>
                </>
              )}
            </div>
          </div>
        </header>

        {/* WORKSPACE 2-COLUMN BODY */}
        <div className="grid grid-cols-1 items-start gap-8 lg:grid-cols-12">
          <div className="space-y-6 lg:col-span-8">
            <EditProjectDetails
              project={project as ProjectType}
              masterLists={masterLists}
              userRole={userProfile?.role || ''}
            />
            {showDeliverablesSection && (
              <DeliverableList
                projectId={project.id}
                projectDueDate={project.due_date}
                deliverables={deliverables}
                profiles={profiles || []}
                defaultAssigneeId={defaultDeliverableAssigneeId}
                tableAvailable={deliverablesTableAvailable}
              />
            )}
            <VideoList
              videos={videos}
              projectId={project.id}
              projectDueDate={project.due_date}
              projectCategory={category}
              workScope={workScope}
              profiles={profiles || []}
              assignments={project.project_assignments || []}
              currentUserId={user?.id ?? null}
              currentUserRole={userProfile?.role ?? null}
              initialFilterMine={initialFilterMine}
            />
          </div>

          <aside className="space-y-6 lg:col-span-4">
            <AssignedTeam
              projectId={project.id}
              projectCategory={category}
              workScope={workScope}
              assignments={project.project_assignments}
              profiles={profiles || []}
              workloadData={workloadData || []}
              videos={videos}
            />
            <FeedbackManager
              projectId={project.id}
              feedbackSubmission={feedbackSubmission}
              videos={videos}
            />
          </aside>
        </div>
      </div>
    </div>
  );
}
