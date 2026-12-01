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
import { projectDeadlineState } from '@/lib/dates';
import {
  isProjectCompleted,
  isProjectOngoing,
  isProjectParked,
  type MetricProject,
} from '@/lib/reports/metrics';
import { isVideoAi } from '@/lib/project-categories';
import { roleTheme } from '@/lib/roles';
import { type Project } from '@/lib/types';
import { PageHeader } from '@/components/PageHeader';
import { BRAND_BUTTON_CLASS, TYPE } from '@/components/projects/FormPrimitives';
import { cn } from '@/lib/utils';
import MyProjectsWorkspace, {
  type AttentionAudioItem,
  type AttentionDeadlineItem,
  type AttentionIdActionItem,
  type AttentionMissingInfoItem,
  type AttentionRevisionItem,
  type ViewAsOption,
} from './MyProjectsWorkspace';

export const revalidate = 0;

type RawProfile = {
  id: string;
  full_name: string;
  role: string | null;
  default_project_role?: string | null;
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
      .select('id, full_name, role, default_project_role, is_active')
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

  // Fetch projects via project_assignments, per-video main_editor_id, AND project_deliverables assignee
  const [assignmentsRes, editedVideosRes, assignedDeliverablesRes] = await Promise.all([
    supabase
      .from('project_assignments')
      .select('project_id, role')
      .eq('profile_id', targetId),
    supabase.from('videos').select('project_id').eq('main_editor_id', targetId),
    supabase.from('project_deliverables').select('project_id').eq('assignee_id', targetId),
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
  if (!assignedDeliverablesRes.error && assignedDeliverablesRes.data) {
    for (const d of assignedDeliverablesRes.data) {
      if (typeof d.project_id === 'number') {
        projectIdSet.add(d.project_id);
        if (!rolesByProjectId[d.project_id] || rolesByProjectId[d.project_id].length === 0) {
          rolesByProjectId[d.project_id] = ['Deliverable Owner'];
        }
      }
    }
  }

  const projectIds = [...projectIdSet];

  const [projectsRes, projectDeliverablesRes] =
    projectIds.length > 0
      ? await Promise.all([
          supabase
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
            .order('due_date', { ascending: true }),
          supabase
            .from('project_deliverables')
            .select('*')
            .in('project_id', projectIds),
        ])
      : [{ data: [], error: null }, { data: [], error: null }];

  const deliverablesByProject = new Map<number, Project['project_deliverables']>();
  if (!projectDeliverablesRes.error && projectDeliverablesRes.data) {
    for (const d of projectDeliverablesRes.data as NonNullable<Project['project_deliverables']>) {
      const list = deliverablesByProject.get(d.project_id) ?? [];
      list.push(d);
      deliverablesByProject.set(d.project_id, list);
    }
  }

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
      project_deliverables: deliverablesByProject.get(p.id) ?? [],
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
  let myDirectActiveDeliverables = 0;
  let allOngoingDeliverablesLeft = 0;
  let myAudioPendingTotal = 0;
  const revisionItems: AttentionRevisionItem[] = [];
  const urgentDeadlines: AttentionDeadlineItem[] = [];
  const audioQueueItems: AttentionAudioItem[] = [];
  const missingInfoItems: AttentionMissingInfoItem[] = [];
  const idActionItems: AttentionIdActionItem[] = [];

  for (const proj of ongoingProjects) {
    const videos = proj.videos ?? [];
    const deliverables = proj.project_deliverables ?? [];
    const remaining = videos.filter(v => v.status !== 'Done');
    allOngoingVideosLeft += remaining.length;

    const remainingDelivs = deliverables.filter(d => d.status !== 'Done');
    allOngoingDeliverablesLeft += remainingDelivs.length;
    const myRemainingDelivs = remainingDelivs.filter(
      d => d.assignee_id === targetId && d.status !== 'Review',
    );
    myDirectActiveDeliverables += myRemainingDelivs.length;

    for (const d of deliverables) {
      if (d.status === 'In Progress' && d.revision_notes) {
        const relevant = !d.assignee_id || d.assignee_id === targetId;
        if (relevant) {
          revisionItems.push({
            projectId: proj.id,
            courseName: proj.course_name,
            videoId: d.id,
            videoTitle: d.title,
            notes: d.revision_notes,
            isDirectEditor: d.assignee_id === targetId,
            isAudioRework: false,
            revisionSource: d.revision_source ?? 'lecturer',
            revisionAuthorName: d.revision_author_name ?? null,
          });
        }
      }
    }

    const myOwnedVideos = videos.filter(v => v.main_editor_id === targetId);
    const myRemaining = remaining.filter(
      v => v.main_editor_id === targetId && v.status !== 'Review',
    );
    myDirectActiveVideos += myRemaining.length;
    const hasSubsetMine = myOwnedVideos.length > 0 && myOwnedVideos.length < videos.length;
    const projRoles = rolesByProjectId[proj.id] ?? [];
    const isSoundEngineerOnlyOnProject =
      projRoles.length > 0 &&
      projRoles.every(r => r === 'Sound Engineer') &&
      myOwnedVideos.length === 0;
    const isIdOrAssistant =
      projRoles.includes('Instructional Designer') ||
      projRoles.includes('Assistant Editor') ||
      projRoles.includes('Assistant Videographer');

    // Sound Engineer parallel audio queue (excludes AI videos)
    if (projRoles.includes('Sound Engineer') && videos.length > 0) {
      const pendingAudio = videos.filter(
        v =>
          !isVideoAi(v, proj.work_scope) &&
          !v.audio_done &&
          v.status !== 'Review' &&
          v.status !== 'Done',
      );
      if (pendingAudio.length > 0) {
        myAudioPendingTotal += pendingAudio.length;
        audioQueueItems.push({
          projectId: proj.id,
          courseName: proj.course_name,
          pendingAudioCount: pendingAudio.length,
          totalVideos: videos.length,
        });
      }
    }

    // Instructional Designer review / closeout follow-up
    if (projRoles.includes('Instructional Designer') && videos.length > 0) {
      const reviewCount = videos.filter(v => v.status === 'Review').length;
      const allDone = remaining.length === 0;
      if (allDone || reviewCount > 0) {
        idActionItems.push({
          projectId: proj.id,
          courseName: proj.course_name,
          reviewCount,
          allDone,
          totalVideos: videos.length,
        });
      }
    }

    // Missing Faculty / Study Program / University Unit on this project
    const hasUnitOrFaculty = Boolean(
      proj.prodi_id ||
        proj.faculty_id ||
        proj.prodi?.name ||
        proj.faculties?.name ||
        proj.requester_name?.trim(),
    );
    if (!hasUnitOrFaculty) {
      missingInfoItems.push({
        projectId: proj.id,
        courseName: proj.course_name,
        missingUnit: true,
      });
    }

    for (const v of videos) {
      if (v.status === 'Video Editing' && v.revision_notes) {
        // Sound Engineers only see revisions explicitly flagged for audio rework (`audio_done = false`).
        // Multi-editor DCS staff only see revisions on their own videos (unless they are also ID/Assistant).
        const relevantForMember = isSoundEngineerOnlyOnProject
          ? !isVideoAi(v, proj.work_scope) && !v.audio_done
          : hasSubsetMine && !isIdOrAssistant
            ? v.main_editor_id === targetId
            : true;

        if (relevantForMember) {
          revisionItems.push({
            projectId: proj.id,
            courseName: proj.course_name,
            videoId: v.id,
            videoTitle: v.title,
            notes: v.revision_notes,
            isDirectEditor: v.main_editor_id === targetId,
            isAudioRework: isSoundEngineerOnlyOnProject,
            revisionSource: v.revision_source ?? 'lecturer',
            revisionAuthorName: v.revision_author_name ?? null,
          });
        }
      }

      // Missing link or duration on THIS editor's videos already in Review/Done
      if (
        v.main_editor_id === targetId &&
        (v.status === 'Review' || v.status === 'Done')
      ) {
        const missingLink = !v.video_link?.trim();
        const missingDuration =
          (v.duration_minutes ?? 0) <= 0 && (v.duration_seconds ?? 0) <= 0;
        if (missingLink || missingDuration) {
          missingInfoItems.push({
            projectId: proj.id,
            courseName: proj.course_name,
            videoId: v.id,
            videoTitle: v.title,
            missingLink,
            missingDuration,
          });
        }
      }
    }

    // Team-owed deadline scoped to THIS member:
    // - For Sound-Engineer-only projects, evaluate ONLY videos whose audio is not yet done.
    // - For editors, evaluate their own videos (ignoring Review & already-done videos).
    const dl = isSoundEngineerOnlyOnProject
      ? projectDeadlineState({
          ...proj,
          videos: videos.map(v =>
            v.audio_done || isVideoAi(v, proj.work_scope) ? { ...v, status: 'Done' } : v,
          ),
        })
      : projectDeadlineState(proj, { forMemberId: targetId });
    if (
      (dl.kind === 'team_overdue' || dl.kind === 'team_upcoming') &&
      dl.effectiveDueDate &&
      dl.daysLeft != null &&
      dl.daysLeft <= 7
    ) {
      urgentDeadlines.push({
        projectId: proj.id,
        courseName: proj.course_name,
        dueDate: dl.effectiveDueDate,
        daysLeft: dl.daysLeft,
        remainingVideos: dl.teamOwedCount,
        hasSubsetMine,
      });
    }
  }

  // Prioritize revisions on videos directly edited by this person first
  revisionItems.sort((a, b) => Number(b.isDirectEditor) - Number(a.isDirectEditor));
  urgentDeadlines.sort((a, b) => a.daysLeft - b.daysLeft);
  audioQueueItems.sort((a, b) => b.pendingAudioCount - a.pendingAudioCount);
  idActionItems.sort((a, b) => Number(b.allDone) - Number(a.allDone) || b.reviewCount - a.reviewCount);

  const overdueCount = urgentDeadlines.filter(d => d.daysLeft < 0).length;
  const completedVideosCount = completedProjects.reduce(
    (sum, p) => sum + (p.videos ?? []).filter(v => v.status === 'Done').length,
    0,
  );
  const completedDeliverablesCount = completedProjects.reduce(
    (sum, p) => sum + (p.project_deliverables ?? []).filter(d => d.status === 'Done').length,
    0,
  );
  const isNonVideoSpecialty = Boolean(
    targetProfile.default_project_role &&
      targetProfile.default_project_role !== 'Sound Engineer',
  );
  const isSoundEngineerSpecialty = targetProfile.default_project_role === 'Sound Engineer';

  const activeMetric = (() => {
    if (isSoundEngineerSpecialty && myDirectActiveVideos === 0) {
      return {
        label: 'Audio Pending',
        value: myAudioPendingTotal,
        sub:
          audioQueueItems.length > 0
            ? `Across ${audioQueueItems.length} ${audioQueueItems.length === 1 ? 'project' : 'projects'} waiting on audio`
            : 'No videos waiting on audio right now',
      };
    }
    if (isNonVideoSpecialty && myDirectActiveVideos === 0) {
      const value =
        myDirectActiveDeliverables > 0
          ? myDirectActiveDeliverables
          : allOngoingDeliverablesLeft;
      return {
        label: 'Deliverables Left',
        value,
        sub:
          myDirectActiveDeliverables > 0 && allOngoingDeliverablesLeft > myDirectActiveDeliverables
            ? `${allOngoingDeliverablesLeft} total unfinished across assigned projects`
            : 'Unfinished deliverables across assigned projects',
      };
    }
    if (myDirectActiveVideos > 0 && myDirectActiveDeliverables > 0) {
      return {
        label: 'My Items to Complete',
        value: myDirectActiveVideos + myDirectActiveDeliverables,
        sub: `${myDirectActiveVideos} videos · ${myDirectActiveDeliverables} deliverables`,
      };
    }
    if (myDirectActiveVideos > 0) {
      return {
        label: 'My Videos to Edit',
        value: myDirectActiveVideos,
        sub: `${allOngoingVideosLeft} total unfinished across assigned projects`,
      };
    }
    if (myDirectActiveDeliverables > 0 || (allOngoingDeliverablesLeft > 0 && allOngoingVideosLeft === 0)) {
      const value =
        myDirectActiveDeliverables > 0
          ? myDirectActiveDeliverables
          : allOngoingDeliverablesLeft;
      return {
        label: 'Deliverables Left',
        value,
        sub: 'Unfinished deliverables across assigned projects',
      };
    }
    if (myAudioPendingTotal > 0) {
      return {
        label: 'Audio Pending',
        value: myAudioPendingTotal,
        sub: `Across ${audioQueueItems.length} ${audioQueueItems.length === 1 ? 'project' : 'projects'} waiting on audio`,
      };
    }
    if (allOngoingDeliverablesLeft > 0 && allOngoingVideosLeft > 0) {
      return {
        label: 'Active Items Left',
        value: allOngoingVideosLeft + allOngoingDeliverablesLeft,
        sub: `${allOngoingVideosLeft} videos · ${allOngoingDeliverablesLeft} deliverables`,
      };
    }
    return {
      label: 'Active Videos Left',
      value: allOngoingVideosLeft,
      sub: 'Unfinished videos across assigned projects',
    };
  })();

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
    <div className="min-h-full bg-[#f6f8fb]">
      <PageHeader
        title={viewingOther ? `${targetProfile.full_name}’s Projects` : 'My Projects'}
        meta={
          targetProfile.role ? (
            <span
              className={cn(
                'rounded-full border px-2.5 py-0.5 text-xs font-semibold',
                theme.headingClass,
              )}
            >
              {targetProfile.role}
            </span>
          ) : undefined
        }
        actions={
          <>
            {yearScope.years.length > 0 && (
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
            )}

            <Link
              href={`/reports?member=${targetId}`}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-[13px] font-semibold text-slate-700 shadow-2xs transition-colors duration-150 hover:border-[var(--brand-border)] hover:bg-[var(--brand-soft)] hover:text-[color:var(--brand-ink)]"
            >
              <FileBarChart2 className="h-4 w-4" />
              {viewingOther ? 'Member Report' : 'My Report'}
            </Link>

            {currentProfile.role !== 'Digital Content Specialist' && (
              <Link
                href="/projects/new"
                className={cn(BRAND_BUTTON_CLASS, 'px-4 py-2 text-[13px]')}
              >
                <Plus className="h-4 w-4" />
                New project
              </Link>
            )}
          </>
        }
      />

      <div className="mx-auto w-full max-w-[1440px] space-y-6 px-5 py-6 sm:px-8">
        {/* 4-Column Personal KPI Snapshot Strip */}
        <section className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-2xl border border-blue-200/90 bg-gradient-to-br from-blue-50 via-blue-50/45 to-white px-5 py-4 shadow-[0_4px_14px_-4px_rgba(37,99,235,0.14),0_1px_3px_rgba(15,23,42,0.05)] transition-shadow duration-150 hover:shadow-[0_8px_20px_-6px_rgba(37,99,235,0.2)]">
            <p className={cn(TYPE.metaLabel, 'text-blue-950/75')}>Ongoing Projects</p>
            <p className="mt-1.5 text-2xl font-bold tabular-nums text-[#184f95]">
              {ongoingProjects.length}
            </p>
            <p
              className={cn(
                'mt-1 text-xs',
                behindTermCount > 0 ? 'font-semibold text-amber-700' : 'text-slate-600',
              )}
            >
              {behindTermCount > 0
                ? `${behindTermCount} carry-over behind active term`
                : pendingProjects.length > 0
                  ? `${pendingProjects.length} parked / pending`
                  : 'All on current schedule'}
            </p>
          </div>

          <div className="rounded-2xl border border-indigo-200/90 bg-gradient-to-br from-indigo-50 via-indigo-50/40 to-white px-5 py-4 shadow-[0_4px_14px_-4px_rgba(79,70,229,0.12),0_1px_3px_rgba(15,23,42,0.05)] transition-shadow duration-150 hover:shadow-[0_8px_20px_-6px_rgba(79,70,229,0.18)]">
            <p className={cn(TYPE.metaLabel, 'text-indigo-950/75')}>
              {activeMetric.label}
            </p>
            <p className="mt-1.5 text-2xl font-bold tabular-nums text-indigo-900">
              {activeMetric.value}
            </p>
            <p className="mt-1 text-xs text-slate-600">{activeMetric.sub}</p>
          </div>

          <div
            className={cn(
              'rounded-2xl border px-5 py-4 transition-shadow duration-150',
              overdueCount > 0
                ? 'border-rose-200/95 bg-gradient-to-br from-rose-50 via-rose-50/50 to-white shadow-[0_4px_14px_-4px_rgba(225,29,72,0.14),0_1px_3px_rgba(15,23,42,0.05)] hover:shadow-[0_8px_20px_-6px_rgba(225,29,72,0.2)]'
                : revisionItems.length > 0
                  ? 'border-amber-200/95 bg-gradient-to-br from-amber-50 via-amber-50/50 to-white shadow-[0_4px_14px_-4px_rgba(217,119,6,0.14),0_1px_3px_rgba(15,23,42,0.05)] hover:shadow-[0_8px_20px_-6px_rgba(217,119,6,0.2)]'
                  : 'border-slate-200/95 bg-white shadow-[0_4px_14px_-4px_rgba(15,23,42,0.08),0_1px_3px_rgba(15,23,42,0.05)]',
            )}
          >
            <p
              className={cn(
                TYPE.metaLabel,
                overdueCount > 0
                  ? 'text-rose-950/75'
                  : revisionItems.length > 0
                    ? 'text-amber-950/75'
                    : 'text-slate-600',
              )}
            >
              Action Needed
            </p>
            <p
              className={cn(
                'mt-1.5 text-2xl font-bold tabular-nums',
                overdueCount > 0
                  ? 'text-[#b91c1c]'
                  : revisionItems.length > 0
                    ? 'text-[#9a5b00]'
                    : 'text-emerald-700',
              )}
            >
              {revisionItems.length + overdueCount}
            </p>
            <p className="mt-1 text-xs text-slate-600">
              {revisionItems.length} revisions · {overdueCount} overdue
            </p>
          </div>

          <div className="rounded-2xl border border-emerald-200/95 bg-gradient-to-br from-emerald-50 via-emerald-50/45 to-white px-5 py-4 shadow-[0_4px_14px_-4px_rgba(22,163,74,0.14),0_1px_3px_rgba(15,23,42,0.05)] transition-shadow duration-150 hover:shadow-[0_8px_20px_-6px_rgba(22,163,74,0.2)]">
            <p className={cn(TYPE.metaLabel, 'text-emerald-950/75')}>Completed ({scopeName})</p>
            <p className="mt-1.5 text-2xl font-bold tabular-nums text-[#15803d]">
              {completedProjects.length}{' '}
              <span className="text-sm font-medium text-slate-600">
                {completedProjects.length === 1 ? 'project' : 'projects'}
              </span>
            </p>
            <p className="mt-1 text-xs text-slate-600">
              {completedDeliverablesCount > 0 && completedVideosCount > 0
                ? `${completedVideosCount} videos · ${completedDeliverablesCount} deliverables done`
                : completedDeliverablesCount > 0 || (isNonVideoSpecialty && completedVideosCount === 0)
                  ? `${completedDeliverablesCount} ${completedDeliverablesCount === 1 ? 'deliverable' : 'deliverables'} completed`
                  : `${completedVideosCount} videos approved`}
            </p>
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
          audioQueueItems={audioQueueItems}
          missingInfoItems={missingInfoItems}
          idActionItems={idActionItems}
        />
      </div>
    </div>
  );
}
