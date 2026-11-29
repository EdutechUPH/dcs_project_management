// src/app/analytics/page.tsx
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { PageHeader } from "@/components/PageHeader";
import AnalyticsFilters from "./AnalyticsFilters";
import { FilterStatusProvider, StaleBanner, StaleContent } from "@/components/insight/FilterStatus";
import PortfolioBreakdown from "./PortfolioBreakdown";
import PipelineFunnel, { type PipelineStage } from "./PipelineFunnel";
import DeadlineRisk, { type AtRiskProject, type RiskBucket } from "./DeadlineRisk";
import StackedWorkloadChart, { type EditorRuntimeRow } from "./StackedWorkloadChart";
import KeyMetrics from "./KeyMetrics";
import VideoCompletionTrend from "./VideoCompletionTrend";
import EditorLeaderboard from "./EditorLeaderboard";
import FeedbackCategoryChart from "./FeedbackCategoryChart";
import FeedbackCommentsList from "./FeedbackCommentsList";
import SatisfactionTrend from "./SatisfactionTrend";
import SoundEngineerTable from "./SoundEngineerTable";
import OnTimeDeliveryTable, { type OnTimeEntry } from "./OnTimeDeliveryTable";
import RevisionStats from "./RevisionStats";
import { ChartCard, SectionHeading, StatTile, EmptyState } from "./ui";
import {
  InfoFrame,
  InfoTag,
  ScopeVisual,
  SwatchVisual,
} from "@/components/insight/InfoVisuals";
import { PIPELINE_STAGES, SERIES, formatMinutes } from "./chart-theme";
import { type AnalyticsData, type KeyMetricsData } from "@/lib/types";
import { academicYearDateBounds, getYearScope } from "@/lib/academic-year";
import {
  CATEGORY_FILTER_OPTIONS,
  getCategoryConfig,
  isTranslationOnlyProject,
  isVideoAi,
  normalizeCategory,
} from "@/lib/project-categories";
import {
  collectFeedbackComments,
  firstFeedback,
  isProjectParked,
  isVideoInProduction,
  projectsByCategory,
  punctuality,
  runtimeMinutes,
  videoCompletedTimestamp,
  videoInActivityWindow,
  type FeedbackRow,
  type MetricProject,
} from "@/lib/reports/metrics";
import { memberOptions } from "@/lib/roles";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { differenceInCalendarDays, endOfDay, format, parseISO, startOfDay, startOfWeek } from 'date-fns';
import { Filter, Gauge, MessageSquareQuote, Scale, Users } from "lucide-react";

// Minimal shapes used by this page
type Named = { id: number | string; name: string; short_name?: string | null };
type ProfileNamed = { id: string; full_name: string | null; role?: string | null };

type FeedbackSub = {
  submitted_at?: string | null;
  rating_final_product?: number | null;
  rating_pre_production?: number | null;
  rating_communication?: number | null;
  rating_quality?: number | null;
  rating_timeliness?: number | null;
  rating_recommendation?: number | null;
  needs_improvement?: boolean | null;
  improvement_aspects?: string | null;
  overall_experience_comments?: string | null;
  created_at?: string | null;
};

type ProjectJoin = {
  id: number;
  created_at?: string | null;
  updated_at?: string | null;
  course_name?: string | null;
  faculty_id?: string | null;
  prodi_id?: string | null;
  lecturer_id?: string | null;
  term_id?: string | null;
  project_type?: string | null;
  project_category?: string | null;
  work_scope?: string[] | null;
  requester_name?: string | null;
  status?: string | null;
  due_date?: string | null;
  faculties?: Named | null;
  prodi?: Named | null;
  lecturers?: Named | null;
  terms?: Named | null;
  feedback_submission?: FeedbackSub | FeedbackSub[] | null;
  project_assignments?: { profile_id: string; role: string; profiles?: { id: string; full_name: string | null; role?: string | null } | null }[];
};

type VideoRow = {
  id?: number | null;
  status: string;
  created_at?: string | null;
  duration_minutes?: number | null;
  duration_seconds?: number | null;
  main_editor_id?: string | null;
  updated_at?: string | null;
  /** Per-video deadline; NULL means inherit projects.due_date. */
  due_date?: string | null;
  /** First hand-off to the lecturer, stamped by DB trigger. NULL before tracking existed. */
  delivered_at?: string | null;
  /** Completion stamp written by DB trigger when status transitions to 'Done'. */
  completed_at?: string | null;
  /** Parallel audio editing flag toggled by Sound Engineer. */
  audio_done?: boolean | null;
  /** True when video is AI-produced (separately coloured in Analytics, excluded from Sound Engineer queue). */
  is_ai_video?: boolean | null;
  projects?: ProjectJoin | null;
  profiles?: ProfileNamed | null;
};

type Mappable = {
  id: number | string;
  name?: string;
  full_name?: string;
};

const GROUP_LABELS: Record<string, string> = {
  faculty: "faculty",
  prodi: "program",
  lecturer: "lecturer",
  term: "term",
  editor: "editor",
  type: "category",
};

export const revalidate = 0;

export default async function AnalyticsPage(props: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const searchParams = await props.searchParams;
  const supabase = await createClient();

  const toArray = (value: string | string[] | undefined): string[] | null => {
    if (!value) return null;
    return Array.isArray(value) ? value : value.split(",");
  };

  // --- Filters ---
  // Default to completion-date ('activity') scope so multi-term carry-over work delivered or
  // approved in the active academic year is credited to the period it was actually completed.
  // Users can still switch to 'term' (By course term) in one click.
  const scope: "term" | "activity" = searchParams.scope === "term" ? "term" : "activity";
  const periodAll = searchParams.period === "all";
  const from = (searchParams.from as string) || null;
  const to = (searchParams.to as string) || null;
  const groupBy = (searchParams.groupBy as string) || "faculty";
  const facultyIds = toArray(searchParams.faculties);
  const prodiIds = toArray(searchParams.prodi);
  const lecturerIds = toArray(searchParams.lecturers);
  const editorIds = toArray(searchParams.editors);
  const categories = toArray(searchParams.categories);

  // --- Academic year default ---
  // The year is not a separate scope here; it is a shortcut that selects its terms. That
  // keeps one mental model — everything on this page is a term filter — and makes the
  // override the obvious thing: change the filter.
  //
  // Note this is STRICTER than the dashboard, which additionally keeps still-running work
  // from earlier years visible as carry-over. Analytics reports on a cohort, so 2026/2027
  // means exactly the projects commissioned in 2026/2027. The two pages can therefore
  // report different live counts for the same year, which is correct but worth stating —
  // the scope note under the title does.
  // --- Batch 1: academic year scope + independent filter lists and total count ---
  const [
    yearScope,
    { data: faculties },
    { data: prodi },
    { data: lecturers },
    { data: editors },
    { count: unfilteredVideoCount },
  ] = await Promise.all([
    getYearScope(supabase),
    supabase.from("faculties").select("id, name, short_name"),
    supabase.from("prodi").select("id, name"),
    supabase.from("lecturers").select("id, name"),
    supabase.from("profiles").select("id, full_name, role"),
    // The "of N" denominator for the scope note. Mirrors the main query's inner join so
    // the two counts are comparable, and is head-only so it costs a count, not a payload.
    supabase.from("videos").select("id, projects!inner(id)", { count: "exact", head: true }),
  ]);
  const defaultTermIds = yearScope.activeTermIds.map(String);

  // Absent means "not chosen yet" → default to the active year in Course Term mode.
  // In Activity Period mode, Terms are NOT auto-defaulted so cross-term carry-over work
  // delivered/approved during the window is included.
  const termsParam = searchParams.terms;
  const termIds =
    scope === "activity"
      ? toArray(termsParam)
      : termsParam === undefined && defaultTermIds.length > 0
        ? defaultTermIds
        : toArray(termsParam);
  const usingYearDefault = scope === "term" && termsParam === undefined && defaultTermIds.length > 0;
  const defaultActivityRange = academicYearDateBounds(yearScope.active?.name);
  const usingActivityYearDefault = scope === "activity" && !periodAll && !from && !to && defaultActivityRange != null;
  const effectiveActivityFrom =
    scope === "activity"
      ? periodAll
        ? null
        : (from ?? defaultActivityRange?.from ?? null)
      : null;
  const effectiveActivityTo =
    scope === "activity"
      ? periodAll
        ? null
        : (to ?? defaultActivityRange?.to ?? null)
      : null;

  // --- Main Query (videos) + parallel Project-level category query ---
  const buildVideoQuery = (includeOptionalCols: boolean) => {
    let q = supabase.from("videos").select(
      `
      id,
      status,
      created_at,
      duration_minutes,
      duration_seconds,
      main_editor_id,
      due_date,
      delivered_at,
      ${includeOptionalCols ? "completed_at, audio_done, is_ai_video," : ""}
      projects!inner (
        id,
        created_at,
        course_name,
        faculty_id,
        prodi_id,
        lecturer_id,
        term_id,
        project_type,
        project_category,
        work_scope,
        requester_name,
        status,
        due_date,
        faculties ( id, name, short_name ),
        prodi ( id, name ),
        lecturers ( id, name ),
        terms ( id, name ),
        feedback_submission (
            rating_final_product,
            rating_pre_production,
            rating_communication,
            rating_quality,
            rating_timeliness,
            rating_recommendation,
            needs_improvement,
            improvement_aspects,
            overall_experience_comments,
            submitted_at,
            created_at
        ),
        project_assignments ( profile_id, role, profiles ( id, full_name, role ) )
      ),
      profiles ( id, full_name, role )
    `,
    );
    if (scope === "term" && from) q = q.gte("projects.created_at", from);
    if (scope === "term" && to) q = q.lte("projects.created_at", to);
    if (facultyIds) q = q.in("projects.faculty_id", facultyIds);
    if (prodiIds) q = q.in("projects.prodi_id", prodiIds);
    if (lecturerIds) q = q.in("projects.lecturer_id", lecturerIds);
    if (termIds) q = q.in("projects.term_id", termIds);
    if (categories) q = q.in("projects.project_category", categories);
    if (editorIds) q = q.in("main_editor_id", editorIds);
    return q;
  };

  let projectsQuery = supabase
    .from("projects")
    .select(`
      id,
      course_name,
      status,
      project_category,
      work_scope,
      requester_name,
      faculties ( id, name, short_name ),
      lecturers ( id, name ),
      terms ( id, name ),
      feedback_submission (
        rating_final_product,
        rating_pre_production,
        rating_communication,
        rating_quality,
        rating_timeliness,
        rating_recommendation,
        needs_improvement,
        improvement_aspects,
        overall_experience_comments,
        submitted_at,
        created_at
      ),
      videos ( status )
    `);

  if (scope === "term" && from) projectsQuery = projectsQuery.gte("created_at", from);
  if (scope === "term" && to) projectsQuery = projectsQuery.lte("created_at", to);
  if (facultyIds) projectsQuery = projectsQuery.in("faculty_id", facultyIds);
  if (prodiIds) projectsQuery = projectsQuery.in("prodi_id", prodiIds);
  if (lecturerIds) projectsQuery = projectsQuery.in("lecturer_id", lecturerIds);
  if (termIds) projectsQuery = projectsQuery.in("term_id", termIds);
  if (categories) projectsQuery = projectsQuery.in("project_category", categories);

  const [initialQueryRes, projectsRes] = await Promise.all([buildVideoQuery(true), projectsQuery]);
  const queryRes = initialQueryRes.error?.code === "42703"
    ? await buildVideoQuery(false)
    : initialQueryRes;
  if (queryRes.error) {
    console.error("Error fetching data:", queryRes.error);
    return <p>Error loading data.</p>;
  }

  const rawVideos: VideoRow[] = (queryRes.data ?? []) as unknown as VideoRow[];

  // Fetch approval logs before Activity Period filtering so videos without `completed_at`
  // still match their recorded lecturer approval date.
  type RevisionLogRow = {
    video_id: number;
    status_context: string | null;
    created_at: string | null;
    author_type?: string | null;
    visibility?: string | null;
  };
  const rawVideoIds = rawVideos.map(v => v.id).filter((id): id is number => id != null);
  const initialRevisionLogsRes = rawVideoIds.length > 0
    ? await supabase
        .from("video_feedback_log")
        .select("video_id, status_context, created_at, author_type, visibility")
        .in("video_id", rawVideoIds)
    : { data: [] as RevisionLogRow[], error: null };
  const revisionLogsResult =
    initialRevisionLogsRes.error?.code === "42703" && rawVideoIds.length > 0
      ? await supabase
          .from("video_feedback_log")
          .select("video_id, status_context, created_at")
          .in("video_id", rawVideoIds)
      : initialRevisionLogsRes;
  const allRevisionLogs = (revisionLogsResult.data ?? []) as RevisionLogRow[];

  const approvedAtByVideo = new Map<number, number>();
  allRevisionLogs.forEach(log => {
    if (log.status_context !== 'Approved' || !log.created_at) return;
    const ts = parseISO(log.created_at).getTime();
    const current = approvedAtByVideo.get(log.video_id);
    if (current == null || ts > current) approvedAtByVideo.set(log.video_id, ts);
  });

  // In Activity Period mode, narrow videos to those delivered/approved inside the window
  // (plus active queue when the window covers today, plus undated in-year fallback when
  // using the active-year default range).
  const videos: VideoRow[] = (() => {
    if (scope !== "activity") return rawVideos;
    if (!effectiveActivityFrom && !effectiveActivityTo) return rawVideos;
    const fromMs = effectiveActivityFrom ? parseISO(effectiveActivityFrom).getTime() : null;
    const toMs = effectiveActivityTo ? endOfDay(parseISO(effectiveActivityTo)).getTime() : null;
    const nowMs = Date.now();
    const includesToday =
      (fromMs == null || nowMs >= fromMs) && (toMs == null || nowMs <= toMs);
    const activeTermSet = new Set(yearScope.activeTermIds);
    // Match undated Done videos to the selected academic year when the window matches a year preset.
    const matchedYear = yearScope.years.find(y => {
      const b = academicYearDateBounds(y.name);
      return b && b.from === effectiveActivityFrom && b.to === effectiveActivityTo;
    });
    const fallbackTermSet = matchedYear
      ? new Set(
          yearScope.terms
            .filter(t => t.academic_year_id === matchedYear.id)
            .map(t => t.id),
        )
      : usingActivityYearDefault
        ? activeTermSet
        : new Set<number>();

    return rawVideos.filter(v => {
      if (!v.projects) return false;
      const projTermNum = v.projects.term_id != null ? Number(v.projects.term_id) : null;
      return videoInActivityWindow(v, v.projects as unknown as MetricProject, {
        fromMs,
        toMs,
        approvedAtByVideo,
        includeActiveQueue: includesToday,
        fallbackInWindowTerm: projTermNum != null && fallbackTermSet.has(projTermNum),
      });
    });
  })();

  const scopedVideoIdSet = new Set(videos.map(v => v.id).filter((id): id is number => id != null));
  const revisionLogs = scope === "activity"
    ? allRevisionLogs.filter(l => scopedVideoIdSet.has(l.video_id))
    : allRevisionLogs;

  const projectIdsInScope = Array.from(
    new Set(videos.map(v => v.projects?.id).filter((id): id is number => id != null))
  );

  const deadlineChangesResult = projectIdsInScope.length > 0
    ? await supabase
        .from("due_date_changes")
        .select("id", { count: "exact", head: true })
        .in("project_id", projectIdsInScope)
    : { count: 0 };
  const deadlineChanges = deadlineChangesResult.count ?? 0;

  const scopedProjectsRaw = (projectsRes.data ?? []) as unknown as MetricProject[];
  const scopedProjects = scope === "activity"
    ? scopedProjectsRaw.filter(p => projectIdsInScope.includes(p.id) || (p.videos ?? []).length === 0)
    : scopedProjectsRaw;
  const categoryBreakdown = projectsByCategory(scopedProjects);

  // --- Team Tab Data ---
  const teamVideos = videos.filter(v => v.main_editor_id != null);
  const completedVideos = videos.filter((v) => v.status === "Done");

  // --- Key Metrics ---
  const completedProductionVideos = completedVideos.filter(v => !isTranslationOnlyProject(v.projects));
  const totalMinutes = completedProductionVideos.reduce((acc, v) => acc + (v.duration_minutes ?? 0), 0);
  const totalSeconds = completedProductionVideos.reduce((acc, v) => acc + (v.duration_seconds ?? 0), 0);
  const totalFinishedRuntimeMinutes = completedProductionVideos.reduce(
    (acc, v) => acc + runtimeMinutes(v),
    0,
  );

  // "In production" comes from the shared rule module so Analytics and Reports agree 100%.
  const isVideoActive = (v: VideoRow) =>
    v.projects ? isVideoInProduction(v, v.projects as unknown as MetricProject) : v.status !== 'Done';

  const activeVideos = videos.filter(isVideoActive);
  // Strict subset of `activeVideos` so "In review" can never disagree with "In production".
  const videosInReview = activeVideos.filter(v => v.status === 'Review').length;

  // --- Weekly Trend Data for Overview ---
  // Buckets completed videos by the week they were actually approved. This previously read
  // `v.updated_at || v.projects?.created_at`; since videos.updated_at does not exist (AI_README §11)
  // it silently always used the project's REQUEST date, so the chart was not a completion trend at
  // all. Videos with no recorded approval date are excluded rather than dated by proxy — the count
  // is surfaced under the chart so the gap is visible.
  const trendMap: Record<string, { date: string; count: number; sortKey: number }> = {};
  let completedWithoutDate = 0;

  completedVideos.forEach(v => {
    const approvedAt = videoCompletedTimestamp(v, approvedAtByVideo);
    if (approvedAt == null) {
      completedWithoutDate += 1;
      return;
    }

    // Get start of week (Sunday or Monday depending on locale, default Sunday)
    const weekStart = startOfWeek(new Date(approvedAt));
    const weekLabel = format(weekStart, 'd MMM'); // e.g., "1 Jan", "8 Jan"
    const sortKey = weekStart.getTime();

    if (!trendMap[weekLabel]) {
      trendMap[weekLabel] = { date: weekLabel, count: 0, sortKey };
    }
    trendMap[weekLabel].count += 1;
  });

  const trendData = Object.values(trendMap).sort((a, b) => a.sortKey - b.sortKey);

  // --- Cycle time -----------------------------------------------------------
  // How long a video takes from being logged in the tracker to being approved by the
  // lecturer. The start point is videos.created_at (the earliest per-video timestamp
  // that exists) and the end point is the approval log — the same timestamp the trend
  // chart uses. It is a median rather than a mean because a handful of very old rows
  // would otherwise drag the average somewhere no real video has ever been.
  const cycleDurations = completedVideos
    .map(v => {
      const approvedAt = videoCompletedTimestamp(v, approvedAtByVideo);
      if (approvedAt == null || !v.created_at) return null;
      const days = differenceInCalendarDays(new Date(approvedAt), parseISO(v.created_at));
      return days >= 0 ? days : null;
    })
    .filter((d): d is number => d != null)
    .sort((a, b) => a - b);

  const medianCycleDays = cycleDurations.length > 0
    ? cycleDurations.length % 2 === 1
      ? cycleDurations[(cycleDurations.length - 1) / 2]
      : (cycleDurations[cycleDurations.length / 2 - 1] + cycleDurations[cycleDurations.length / 2]) / 2
    : null;

  // --- Pipeline snapshot ----------------------------------------------------
  // Where every video in scope currently sits, in workflow order. Videos parked in
  // Pending or Cancelled projects are reported separately — they are not in flight and
  // counting them as "Requested" would overstate the queue.
  const parkedVideos = videos.filter(
    v => v.status !== 'Done' && v.projects != null && isProjectParked(v.projects)
  ).length;

  const pipelineCounts = new Map<string, number>();
  videos.forEach(v => {
    if (v.status !== 'Done' && !isVideoActive(v)) return; // parked, counted above
    pipelineCounts.set(v.status, (pipelineCounts.get(v.status) ?? 0) + 1);
  });

  const pipelineData: PipelineStage[] = [
    // Known stages first, in real workflow order…
    ...PIPELINE_STAGES.filter(stage => (pipelineCounts.get(stage) ?? 0) > 0).map(stage => ({
      stage,
      count: pipelineCounts.get(stage) ?? 0,
    })),
    // …then anything the enum grows later, so a new status is never silently dropped.
    ...Array.from(pipelineCounts.entries())
      .filter(([stage]) => !PIPELINE_STAGES.includes(stage as (typeof PIPELINE_STAGES)[number]))
      .map(([stage, count]) => ({ stage, count })),
  ];

  // --- Deadline risk --------------------------------------------------------
  // Only TEAM-OWED active videos are evaluated against deadlines — videos already handed
  // over to a lecturer (`Review`) are waiting on lecturer approval and must never inflate
  // overdue counts (matching Dashboard, Team Workload, and My Projects).
  const today = startOfDay(new Date());
  const riskCounts = { overdue: 0, week: 0, month: 0, later: 0, none: 0 };
  const overdueByProject = new Map<number, { courseName: string; dueDate: string | null; daysLate: number; remaining: number }>();

  const teamOwedActiveVideos = activeVideos.filter(v => v.status !== 'Review');

  teamOwedActiveVideos.forEach(v => {
    const deadline = v.due_date ?? v.projects?.due_date ?? null;
    if (!deadline) {
      riskCounts.none += 1;
      return;
    }

    const daysLeft = differenceInCalendarDays(parseISO(deadline), today);
    if (daysLeft < 0) {
      riskCounts.overdue += 1;
      const project = v.projects;
      if (project?.id != null) {
        const existing = overdueByProject.get(project.id);
        const daysLate = -daysLeft;
        const isLater = daysLate > (existing?.daysLate ?? 0);
        overdueByProject.set(project.id, {
          courseName: project.course_name?.trim() || `Project #${project.id}`,
          dueDate: isLater || !existing ? deadline : existing.dueDate,
          daysLate: Math.max(existing?.daysLate ?? 0, daysLate),
          remaining: (existing?.remaining ?? 0) + 1,
        });
      }
    } else if (daysLeft <= 7) {
      riskCounts.week += 1;
    } else if (daysLeft <= 30) {
      riskCounts.month += 1;
    } else {
      riskCounts.later += 1;
    }
  });

  const riskBuckets: RiskBucket[] = [
    { key: "overdue", label: "Past deadline", count: riskCounts.overdue },
    { key: "week", label: "Due within 7 days", count: riskCounts.week },
    { key: "month", label: "Due in 8–30 days", count: riskCounts.month },
    { key: "later", label: "More than 30 days out", count: riskCounts.later },
    { key: "none", label: "No deadline set", count: riskCounts.none },
  ];

  const atRiskProjects: AtRiskProject[] = Array.from(overdueByProject.entries())
    .map(([projectId, p]) => ({
      projectId,
      courseName: p.courseName,
      dueDate: p.dueDate ? format(parseISO(p.dueDate), "d MMM yyyy") : null,
      daysLate: p.daysLate,
      remaining: p.remaining,
    }))
    .sort((a, b) => (b.daysLate ?? 0) - (a.daysLate ?? 0))
    .slice(0, 5);

  // --- Editor Leaderboard Data ---
  const leaderboardMap: Record<
    string,
    {
      editorId: string;
      editorName: string;
      completedVideos: number;
      inReviewVideos: number;
      inReviewMinutes: number;
      activeVideos: number;
      minutesProduced: number;
    }
  > = {};

  teamVideos.forEach(v => {
    const editorId = v.main_editor_id ?? "unassigned";
    const editorName = v.profiles?.full_name ?? "Unassigned";

    if (editorId === "unassigned") return;

    if (!leaderboardMap[editorId]) {
      leaderboardMap[editorId] = {
        editorId,
        editorName,
        completedVideos: 0,
        inReviewVideos: 0,
        inReviewMinutes: 0,
        activeVideos: 0,
        minutesProduced: 0,
      };
    }

    if (v.status === 'Done') {
      leaderboardMap[editorId].completedVideos += 1;
      if (!isTranslationOnlyProject(v.projects)) {
        const minutes = runtimeMinutes(v);
        leaderboardMap[editorId].minutesProduced += minutes;
      }
    } else if (isVideoActive(v)) {
      leaderboardMap[editorId].activeVideos += 1;
      if (v.status === 'Review') {
        leaderboardMap[editorId].inReviewVideos += 1;
        if (!isTranslationOnlyProject(v.projects)) {
          leaderboardMap[editorId].inReviewMinutes += runtimeMinutes(v);
        }
      }
    }
  });
  const leaderboardData = Object.values(leaderboardMap);

  // Concentration of finished runtime in one person. High is a delivery risk, not a
  // compliment — it means the schedule depends on a single editor staying available.
  const teamMinutes = leaderboardData.reduce((sum, e) => sum + e.minutesProduced, 0);
  const topEditorShare = teamMinutes > 0
    ? Math.max(...leaderboardData.map(e => e.minutesProduced)) / teamMinutes * 100
    : null;
  const activeEditors = leaderboardData.filter(e => e.activeVideos > 0).length;
  const totalActiveAssigned = leaderboardData.reduce((sum, e) => sum + e.activeVideos, 0);

  // --- Sound Engineer Data (separate from editor workload) ---
  type SoundEngineerEntry = {
    engineerId: string;
    engineerName: string;
    completedVideos: number;
    audioPendingVideos: number;
    activeVideos: number;
    minutesProduced: number;
  };
  const soundEngineerMap: Record<string, SoundEngineerEntry> = {};

  videos.forEach(v => {
    const seAssignment = v.projects?.project_assignments?.find(a => a.role === 'Sound Engineer');
    if (!seAssignment?.profiles?.full_name) return;

    const engineerId = seAssignment.profile_id;
    const engineerName = seAssignment.profiles.full_name;

    if (!soundEngineerMap[engineerId]) {
      soundEngineerMap[engineerId] = {
        engineerId,
        engineerName,
        completedVideos: 0,
        audioPendingVideos: 0,
        activeVideos: 0,
        minutesProduced: 0,
      };
    }

    if (v.status === 'Done' && !isTranslationOnlyProject(v.projects)) {
      soundEngineerMap[engineerId].completedVideos += 1;
      soundEngineerMap[engineerId].minutesProduced += runtimeMinutes(v);
    } else if (isVideoActive(v)) {
      soundEngineerMap[engineerId].activeVideos += 1;
      if (!v.audio_done && !isVideoAi(v, v.projects?.work_scope) && v.status !== 'Review') {
        soundEngineerMap[engineerId].audioPendingVideos += 1;
      }
    }
  });

  const soundEngineerData = Object.values(soundEngineerMap);

  // --- On-Time Delivery Data (per-video, credited to the video's main editor) ---
  // "Delivered" is the first hand-off to the lecturer, i.e. videos.delivered_at, stamped by a DB
  // trigger when a video first enters 'Review'. That moment is entirely within the team's control,
  // unlike lecturer approval or feedback-form submission.
  //
  // The deadline is the video's own due_date when set, otherwise the parent project's — this is what
  // supports classes that need videos weekly or on a staggered schedule. Both are the LATEST agreed
  // dates; renegotiations are surfaced separately via due_date_changes so a lecturer moving a
  // deadline never reads as team lateness. See AI_README §11.
  //
  // delivered_at and videos.due_date are NULL for everything delivered before this tracking existed,
  // so those videos land in `untracked` and are excluded from the rate rather than assumed on time.
  const onTimeMap: Record<string, OnTimeEntry> = {};

  teamVideos.forEach(v => {
    const editorId = v.main_editor_id;
    const editorName = v.profiles?.full_name;
    if (!editorId || !editorName) return;

    // Only count work actually handed over: delivered to the lecturer, or already finished.
    const isHandedOver = v.delivered_at != null || v.status === 'Review' || v.status === 'Done';
    if (!isHandedOver) return;

    if (!onTimeMap[editorId]) {
      onTimeMap[editorId] = { editorId, editorName, measured: 0, onTime: 0, late: 0, untracked: 0 };
    }
    const entry = onTimeMap[editorId];

    // The shared rule: not tracked when there is no delivery date or no deadline, and a
    // deadline counts as met through the end of that day. This comparison used to live
    // here; it now lives in the metrics module so the report uses the identical one.
    const verdict = v.projects ? punctuality(v, v.projects) : 'not-tracked';
    if (verdict === 'not-tracked') {
      entry.untracked += 1;
      return;
    }

    entry.measured += 1;
    if (verdict === 'on-time') entry.onTime += 1;
    else entry.late += 1;
  });

  const onTimeData = Object.values(onTimeMap);

  // --- Feedback Analysis Data ---
  const satisfactionTrendMap: Record<string, { date: string; sum: number; count: number; sortKey: number }> = {};
  const categoryScores = {
    pre: { sum: 0, count: 0, label: "Pre-Production" },
    comm: { sum: 0, count: 0, label: "Communication" },
    qual: { sum: 0, count: 0, label: "Quality" },
    time: { sum: 0, count: 0, label: "Timeliness" },
    final: { sum: 0, count: 0, label: "Final Product" }
  };

  // Iterate over UNIQUE projects for feedback stats so we don't count same feedback multiple times per video.
  // Handles both object and array embed shapes returned by PostgREST via `firstFeedback()`.
  const feedbackProjectsById = new Map<number, MetricProject>();
  const projectFeedbacks = new Map<number, FeedbackSub>();

  const actFromMs = effectiveActivityFrom ? parseISO(effectiveActivityFrom).getTime() : null;
  const actToMs = effectiveActivityTo ? endOfDay(parseISO(effectiveActivityTo)).getTime() : null;
  const feedbackInWindow = (submittedAt: string) => {
    if (scope !== "activity" || (actFromMs == null && actToMs == null)) return true;
    const ts = parseISO(submittedAt).getTime();
    if (actFromMs != null && ts < actFromMs) return false;
    if (actToMs != null && ts > actToMs) return false;
    return true;
  };

  videos.forEach(v => {
    if (!v.projects?.id) return;
    const proj = v.projects as unknown as MetricProject;
    const fb = firstFeedback(proj) as (FeedbackRow & { created_at?: string | null }) | null;
    if (fb && fb.submitted_at && feedbackInWindow(fb.submitted_at)) {
      projectFeedbacks.set(v.projects.id, fb);
      feedbackProjectsById.set(v.projects.id, proj);
    }
  });

  // Also capture feedback submitted on 0-video projects (e.g. events, design) when not filtered to an editor.
  if (!editorIds) {
    scopedProjectsRaw.forEach(proj => {
      if (projectFeedbacks.has(proj.id)) return;
      const fb = firstFeedback(proj) as (FeedbackRow & { created_at?: string | null }) | null;
      if (fb && fb.submitted_at && feedbackInWindow(fb.submitted_at)) {
        projectFeedbacks.set(proj.id, fb);
        feedbackProjectsById.set(proj.id, proj);
      }
    });
  }

  const feedbackCommentEntries = collectFeedbackComments([...feedbackProjectsById.values()]);

  projectFeedbacks.forEach(fb => {
    // 1. Avg Scores per category (> 0 excludes unanswered zeroes)
    const vals: number[] = [];
    if (fb.rating_pre_production && fb.rating_pre_production > 0) {
      categoryScores.pre.sum += fb.rating_pre_production;
      categoryScores.pre.count++;
      vals.push(fb.rating_pre_production);
    }
    if (fb.rating_communication && fb.rating_communication > 0) {
      categoryScores.comm.sum += fb.rating_communication;
      categoryScores.comm.count++;
      vals.push(fb.rating_communication);
    }
    if (fb.rating_quality && fb.rating_quality > 0) {
      categoryScores.qual.sum += fb.rating_quality;
      categoryScores.qual.count++;
      vals.push(fb.rating_quality);
    }
    if (fb.rating_timeliness && fb.rating_timeliness > 0) {
      categoryScores.time.sum += fb.rating_timeliness;
      categoryScores.time.count++;
      vals.push(fb.rating_timeliness);
    }
    if (fb.rating_final_product && fb.rating_final_product > 0) {
      categoryScores.final.sum += fb.rating_final_product;
      categoryScores.final.count++;
      vals.push(fb.rating_final_product);
    }

    // 2. Trend — plotted by actual submission date (`submitted_at`, fallback `created_at`)
    // using the overall mean across all rated categories so the trend matches the headline score.
    const trendDateStr = fb.submitted_at || fb.created_at;
    if (trendDateStr && vals.length > 0) {
      const submissionAvg = vals.reduce((a, b) => a + b, 0) / vals.length;
      const date = parseISO(trendDateStr);
      const weekStart = startOfWeek(date);
      const weekLabel = format(weekStart, 'd MMM');
      const sortKey = weekStart.getTime();

      if (!satisfactionTrendMap[weekLabel]) {
        satisfactionTrendMap[weekLabel] = { date: weekLabel, sum: 0, count: 0, sortKey };
      }
      satisfactionTrendMap[weekLabel].sum += submissionAvg;
      satisfactionTrendMap[weekLabel].count += 1;
    }
  });

  const feedbackCategoryData = [
    { category: 'Pre-production', fullLabel: "Pre-Production", score: categoryScores.pre.count ? categoryScores.pre.sum / categoryScores.pre.count : 0 },
    { category: 'Communication', fullLabel: "Communication", score: categoryScores.comm.count ? categoryScores.comm.sum / categoryScores.comm.count : 0 },
    { category: 'Quality', fullLabel: "Quality", score: categoryScores.qual.count ? categoryScores.qual.sum / categoryScores.qual.count : 0 },
    { category: 'Timeliness', fullLabel: "Timeliness", score: categoryScores.time.count ? categoryScores.time.sum / categoryScores.time.count : 0 },
    { category: 'Final product', fullLabel: "Final Product", score: categoryScores.final.count ? categoryScores.final.sum / categoryScores.final.count : 0 },
  ];

  // Overall satisfaction = mean of the scored categories — identical to the dashed `mean` line
  // on `FeedbackCategoryChart` and `satisfaction().overall` on printed Reports.
  const scoredCategoryMeans = feedbackCategoryData.filter(c => c.score > 0).map(c => c.score);
  const avgScore =
    scoredCategoryMeans.length > 0
      ? scoredCategoryMeans.reduce((sum, s) => sum + s, 0) / scoredCategoryMeans.length
      : null;

  const feedbackResponses = Math.max(
    categoryScores.pre.count,
    categoryScores.comm.count,
    categoryScores.qual.count,
    categoryScores.time.count,
    categoryScores.final.count
  );

  const satisfactionTrendData = Object.values(satisfactionTrendMap)
    .sort((a, b) => a.sortKey - b.sortKey)
    .map(item => ({
      date: item.date,
      score: item.sum / item.count,
      sortKey: item.sortKey // passed for sorting if needed by chart, though mapped out usually
    }));

  // --- General Charts ---
  const getCategory = (video: VideoRow): { name: string; fullName: string } => {
    switch (groupBy) {
      case "faculty": return {
        name: video.projects?.faculties?.short_name || video.projects?.requester_name || "N/A",
        fullName: video.projects?.faculties?.name || video.projects?.requester_name || "N/A",
      };
      case "prodi": return { name: video.projects?.prodi?.name ?? "N/A", fullName: video.projects?.prodi?.name ?? "N/A" };
      case "lecturer": return { name: video.projects?.lecturers?.name ?? "N/A", fullName: video.projects?.lecturers?.name ?? "N/A" };
      case "term": return { name: video.projects?.terms?.name ?? "N/A", fullName: video.projects?.terms?.name ?? "N/A" };
      case "editor": return { name: video.profiles?.full_name ?? "Unassigned", fullName: video.profiles?.full_name ?? "Unassigned" };
      case "type": {
        const cat = normalizeCategory(video.projects?.project_category);
        return { name: cat, fullName: cat };
      }
      default: return { name: "Overall", fullName: "Overall" };
    }
  };

  const aggregatedData = videos.reduce<Record<string, AnalyticsData & { full_category: string }>>((acc, video) => {
    const { name: category, fullName } = getCategory(video);
    if (groupBy === 'editor' && category === 'Unassigned') return acc;
    if (!acc[category]) acc[category] = { category, full_category: fullName, active_count: 0, completed_count: 0 };

    if (video.status === "Done") {
      acc[category].completed_count++;
    } else if (isVideoActive(video)) {
      acc[category].active_count++;
    }

    return acc;
  }, {});

  const analyticsData = Object.values(aggregatedData);

  // --- Workload Data (Standard vs AI Approved + Waiting in Lecturer Review) ---
  const runtimeByEditor = teamVideos.reduce<Record<string, EditorRuntimeRow>>((acc, video) => {
    const editorName = video.profiles?.full_name || "Unassigned";
    if (isTranslationOnlyProject(video.projects)) return acc;
    if (editorName === 'Unassigned') return acc;

    const isApproved = video.status === "Done";
    const isInReview = video.status === "Review" && isVideoActive(video);
    if (!isApproved && !isInReview) return acc;

    if (!acc[editorName]) {
      acc[editorName] = {
        name: editorName,
        approvedStandardMinutes: 0,
        approvedAiMinutes: 0,
        inReviewMinutes: 0,
        inReviewVideos: 0,
        inReviewMissingDuration: 0,
      };
    }

    const minutes = runtimeMinutes(video);
    if (isApproved) {
      if (isVideoAi(video, video.projects?.work_scope)) {
        acc[editorName].approvedAiMinutes += minutes;
      } else {
        acc[editorName].approvedStandardMinutes += minutes;
      }
    } else if (isInReview) {
      acc[editorName].inReviewVideos += 1;
      if (minutes > 0) acc[editorName].inReviewMinutes += minutes;
      else acc[editorName].inReviewMissingDuration += 1;
    }
    return acc;
  }, {});
  const stackedChartData: EditorRuntimeRow[] = Object.values(runtimeByEditor);

  // --- Revision Stats (from the logs fetched above) ---
  // Only 'Revision Requested' entries are revisions. Scope first-pass approval strictly to
  // `completedProductionVideos` so unfinished videos with revisions can never distort or
  // push first-pass approval below 0%.
  const completedProductionIdSet = new Set(
    completedProductionVideos.map(v => v.id).filter((id): id is number => id != null),
  );
  const revisionRequestLogs = revisionLogs.filter(l => l.status_context === 'Revision Requested');
  const isInternalRevision = (l: RevisionLogRow) =>
    l.visibility === 'internal' || l.author_type === 'id' || l.author_type === 'admin';
  const completedExternalRevisions = revisionRequestLogs.filter(
    l => completedProductionIdSet.has(l.video_id) && !isInternalRevision(l),
  );
  const internalRevisionRequests = revisionRequestLogs.filter(isInternalRevision).length;
  const totalRevisionRequests = completedExternalRevisions.length;
  const videosWithRevision = new Set(completedExternalRevisions.map(l => l.video_id)).size;
  const revisionRate = completedProductionVideos.length > 0
    ? Math.round((videosWithRevision / completedProductionVideos.length) * 100)
    : 0;

  const keyMetricsData: KeyMetricsData = {
    total_videos_completed: completedProductionVideos.length,
    total_duration_minutes: totalMinutes,
    total_duration_seconds: totalSeconds,
    avg_satisfaction_score: avgScore,
    videos_in_review: videosInReview,
    active_videos: activeVideos.length,
    median_cycle_days: medianCycleDays,
    cycle_sample: cycleDurations.length,
    first_pass_rate: completedProductionVideos.length > 0 ? 100 - revisionRate : null,
    // Last 12 weeks of the trend, for the tile sparkline.
    completion_sparkline: trendData.slice(-12).map(t => t.count),
  };

  const totalVideoCount = unfilteredVideoCount ?? videos.length;
  // The active-year default is a scope, not a user filter: flagging it as "Filtered" would
  // cry wolf on every first visit and devalue the badge where it matters. The scope note
  // below names the year instead.
  const isFiltered =
    from != null || to != null ||
    categories != null ||
    facultyIds != null || prodiIds != null || lecturerIds != null ||
    (termIds != null && !usingYearDefault) || editorIds != null;

  const activityYears = yearScope.years
    .map(y => {
      const b = academicYearDateBounds(y.name);
      return b ? { name: y.name, from: b.from, to: b.to, isActive: y.is_active } : null;
    })
    .filter((y): y is { name: string; from: string; to: string; isActive: boolean } => y != null)
    .sort((a, b) => (a.isActive === b.isActive ? b.name.localeCompare(a.name) : a.isActive ? -1 : 1));

  const mapToOptions = (items: Mappable[] | null | undefined) =>
    (items ?? []).map((item) => ({ value: item.id.toString(), label: item.full_name || item.name || "" }));

  // Terms nest under their academic year in the dropdown, so picking a whole year is one
  // click on its heading. The active year sorts first — it is the one being reported on.
  const yearById = new Map(yearScope.years.map(y => [y.id, y]));
  const termOptions = yearScope.terms.map(term => {
      const year = term.academic_year_id != null ? yearById.get(term.academic_year_id) : undefined;
      return {
        value: String(term.id),
        label: term.name,
        group: year?.name,
        // Descending code order puts the newest year at the top, and the active year
        // ahead of everything regardless of age.
        groupOrder: year
          ? (year.is_active ? -1 : 1000 - Number(year.code))
          : undefined,
      };
    });

  const groupLabel = GROUP_LABELS[groupBy] ?? groupBy;
  const tabTrigger =
    "rounded-lg text-sm font-medium text-gray-600 data-[state=active]:bg-white data-[state=active]:text-gray-900 data-[state=active]:shadow-sm transition-all";

  return (
    <div className="min-h-screen bg-[#f6f8fb]">
      <PageHeader
        title="Analytics"
        meta={
          isFiltered ? (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-blue-200 bg-blue-50 px-2.5 py-0.5 text-xs font-semibold text-blue-800">
              <Filter className="h-3 w-3" strokeWidth={2.5} />
              Filtered
            </span>
          ) : undefined
        }
        description={
          <>
            {scope === "activity" ? (
              <>
                <span className="font-medium text-[color:var(--brand-ink)]">
                  {effectiveActivityFrom && effectiveActivityTo
                    ? `Completed ${format(parseISO(effectiveActivityFrom), "d MMM yyyy")} – ${format(parseISO(effectiveActivityTo), "d MMM yyyy")}`
                    : "All time (by completion date)"}
                </span>
                {" · "}
              </>
            ) : (
              usingYearDefault && yearScope.active && (
                <>
                  <span className="font-medium text-slate-700">{yearScope.active.name} terms</span>
                  {" · "}
                </>
              )
            )}
            {isFiltered ? (
              <>
                <span className="font-medium text-slate-700">
                  {videos.length.toLocaleString()} of {totalVideoCount.toLocaleString()} videos
                </span>{" "}
                across {projectIdsInScope.length}{" "}
                {projectIdsInScope.length === 1 ? "project" : "projects"}
              </>
            ) : (
              <>
                All {videos.length.toLocaleString()} videos across {projectIdsInScope.length}{" "}
                {projectIdsInScope.length === 1 ? "project" : "projects"}
              </>
            )}
            {" · "}
            {formatMinutes(totalFinishedRuntimeMinutes)} of finished runtime ·{" "}
            {leaderboardData.length} credited {leaderboardData.length === 1 ? "editor" : "editors"}
          </>
        }
        actions={
          <Link
            href="/reports"
            className="inline-flex items-center rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-[13px] font-medium text-slate-700 shadow-2xs transition-colors duration-150 hover:border-slate-300 hover:bg-slate-50 hover:text-slate-900"
          >
            Open printable reports
          </Link>
        }
      />

      <FilterStatusProvider>
        {/* One banner per page; the veil below may be applied to as many regions as needed. */}
        <StaleBanner top="top-28" />
        <AnalyticsFilters
          categories={CATEGORY_FILTER_OPTIONS}
          faculties={mapToOptions(faculties)}
          prodi={mapToOptions(prodi)}
          lecturers={mapToOptions(lecturers)}
          terms={termOptions}
          editors={memberOptions(editors)}
          defaultTermIds={defaultTermIds}
          activeYearName={yearScope.active?.name ?? null}
          scope={scope}
          periodAll={periodAll}
          defaultActivityRange={defaultActivityRange}
          activityYears={activityYears}
          filteredCount={videos.length}
          totalCount={totalVideoCount}
        />

        <StaleContent>
          <div className="px-5 py-6 sm:px-8">
          <Tabs defaultValue="overview" className="space-y-6">
        <TabsList className="grid h-11 w-full grid-cols-3 rounded-xl bg-slate-200/70 p-1">
          <TabsTrigger value="overview" className={tabTrigger}>Delivery & Flow</TabsTrigger>
          <TabsTrigger value="team" className={tabTrigger}>Team Performance</TabsTrigger>
          <TabsTrigger value="feedback" className={tabTrigger}>Quality & Feedback</TabsTrigger>
        </TabsList>

        <TabsContent value="overview" className="space-y-6">
          <KeyMetrics data={keyMetricsData} />

          <SectionHeading title="Flow" />
          <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
            <PipelineFunnel data={pipelineData} parked={parkedVideos} />
            <DeadlineRisk buckets={riskBuckets} atRisk={atRiskProjects} />
          </div>

          <SectionHeading title="Throughput" />
          {trendData.length > 0 ? (
            <VideoCompletionTrend
              data={trendData}
              title="Videos completed per week"
              excludedCount={completedWithoutDate}
            />
          ) : (
            <EmptyState icon={<Gauge className="h-8 w-8" />} title="No dated completions in scope">
              Videos are plotted by their lecturer-approval date. Nothing in this selection has one yet.
            </EmptyState>
          )}
          <PortfolioBreakdown data={analyticsData} groupLabel={groupLabel} />

          {categoryBreakdown.length > 0 && (
            <ChartCard
              title="Projects by category"
              titleNote={
                <InfoFrame title="Project-level count">
                  <ScopeVisual
                    include={[
                      { label: "Video courses", tone: "blue" },
                      { label: "Graphic Design", tone: "violet" },
                      { label: "Workshops & Events", tone: "amber" },
                    ]}
                  />
                  <InfoTag tone="slate">Not narrowed by the Editor filter</InfoTag>
                </InfoFrame>
              }
              footnote={`${scopedProjects.length} ${scopedProjects.length === 1 ? "project" : "projects"} across ${categoryBreakdown.length} ${categoryBreakdown.length === 1 ? "category" : "categories"}`}
            >
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {categoryBreakdown.map(row => {
                  const cfg = getCategoryConfig(row.category);
                  const totalCategoryVideos = row.videosCompleted + row.videosInProduction;
                  return (
                    <div
                      key={row.category}
                      className="rounded-xl border border-gray-200/80 bg-gray-50/50 p-4"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className={`inline-flex items-center rounded-md border px-2 py-0.5 text-xs font-semibold ${cfg.badgeClass}`}
                        >
                          {cfg.label}
                        </span>
                        <span className="text-lg font-bold tabular-nums text-gray-900">
                          {row.projects}
                        </span>
                      </div>
                      <p className="mt-2 text-xs text-gray-600">
                        {row.completedProjects} completed · {row.ongoingProjects} ongoing
                      </p>
                      {totalCategoryVideos > 0 && (
                        <p className="mt-0.5 text-xs text-gray-500">
                          {row.videosCompleted} videos completed
                          {row.videosInProduction > 0 && ` · ${row.videosInProduction} in production`}
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>
            </ChartCard>
          )}
        </TabsContent>

        <TabsContent value="team" className="space-y-6">
          <div className="grid gap-4 md:grid-cols-3">
            <StatTile
              label="Active assignments"
              value={String(totalActiveAssigned)}
              icon={<Users className="h-4 w-4" />}
              accent={SERIES[0]}
              hint={
                activeEditors > 0
                  ? `${(totalActiveAssigned / activeEditors).toFixed(1)} each across ${activeEditors} ${activeEditors === 1 ? "editor" : "editors"}`
                  : "Nobody currently assigned"
              }
              note={
                <InfoFrame title="Counted assignments">
                  <ScopeVisual
                    include={[{ label: "Named video editor", tone: "blue" }]}
                    exclude={[
                      { label: "Inherited from project", tone: "muted" },
                      { label: "Pending / Cancelled", tone: "muted" },
                    ]}
                  />
                </InfoFrame>
              }
            />
            <StatTile
              label="Runtime produced"
              value={formatMinutes(teamMinutes)}
              icon={<Gauge className="h-4 w-4" />}
              accent={SERIES[2]}
              hint={`Across ${leaderboardData.length} credited ${leaderboardData.length === 1 ? "editor" : "editors"}`}
              note={
                <InfoFrame title="Per-video credit">
                  <SwatchVisual
                    items={[
                      { color: SERIES[0], label: "Video editors" },
                      { color: SERIES[2], label: "Sound engineers (overlaps)" },
                    ]}
                  />
                  <InfoTag tone="slate">Credited to the editor named on each video</InfoTag>
                </InfoFrame>
              }
            />
            <StatTile
              label="Busiest editor's share"
              value={topEditorShare == null ? "—" : `${topEditorShare.toFixed(0)}%`}
              tone={topEditorShare == null ? "neutral" : topEditorShare >= 50 ? "warning" : "good"}
              icon={<Scale className="h-4 w-4" />}
              accent={SERIES[6]}
              meter={topEditorShare}
              hint="Of all finished runtime"
              note={
                <InfoFrame title="Concentration check">
                  <div className="space-y-1.5">
                    <div className="flex items-center gap-2 text-[11px]">
                      <span className="h-2 w-10 rounded-full bg-emerald-500" />
                      <span className="font-medium text-emerald-800">&lt;50% Balanced load</span>
                    </div>
                    <div className="flex items-center gap-2 text-[11px]">
                      <span className="h-2 w-20 rounded-full bg-amber-500" />
                      <span className="font-medium text-amber-800">≥50% Bottleneck risk</span>
                    </div>
                  </div>
                </InfoFrame>
              }
            />
          </div>

          <SectionHeading title="Workload" />
          <StackedWorkloadChart data={stackedChartData} title="Runtime produced per editor" />
          <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
            <EditorLeaderboard data={leaderboardData} />
            {soundEngineerData.length > 0 && <SoundEngineerTable data={soundEngineerData} />}
          </div>

          <SectionHeading title="Punctuality" />
          <OnTimeDeliveryTable data={onTimeData} deadlineChanges={deadlineChanges} />
        </TabsContent>

        <TabsContent value="feedback" className="space-y-6">
          <SectionHeading title="Rework" />
          <RevisionStats
            totalRevisionRequests={totalRevisionRequests}
            videosWithRevision={videosWithRevision}
            revisionRate={revisionRate}
            totalCompleted={completedProductionVideos.length}
            internalRevisionRequests={internalRevisionRequests}
          />

          <SectionHeading title="Lecturer feedback" />
          <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
            <FeedbackCategoryChart
              data={feedbackCategoryData}
              title="Average score by category"
              responses={feedbackResponses}
            />
            {satisfactionTrendData.length > 1 ? (
              <SatisfactionTrend data={satisfactionTrendData} title="Satisfaction over time" />
            ) : (
              <EmptyState
                icon={<MessageSquareQuote className="h-8 w-8" />}
                title="Not enough feedback for a trend"
                className="h-full"
              >
                A trend needs responses from at least two different weeks.{" "}
                {satisfactionTrendData.length === 1
                  ? "So far there is only one."
                  : "None have come in for this selection."}
              </EmptyState>
            )}
          </div>

          <FeedbackCommentsList entries={feedbackCommentEntries} />
        </TabsContent>
          </Tabs>
          </div>
        </StaleContent>
      </FilterStatusProvider>
    </div>
  );
}
