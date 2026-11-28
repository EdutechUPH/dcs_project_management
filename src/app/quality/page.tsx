// src/app/quality/page.tsx
//
// Quality & Peer Review workspace.
// Server Component that respects Supabase RLS strictly (never uses service role):
//   - Evaluators receive ONLY their own blind tasks (without `editor_id`).
//   - Editors receive their own anonymized closed-cycle scores via the SECURITY DEFINER
//     `get_peer_review_results()` RPC (which strips `evaluator_id` in Postgres).
//   - Admins additionally receive cycle management, progress tracking, and full team results.

import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { academicYearDateBounds, getYearScope } from '@/lib/academic-year';
import type {
  AdminPeerReviewAssignment,
  AnonymizedPeerReviewResult,
  BlindPeerReviewTask,
  PeerReviewCycle,
  PeerReviewProfileOption,
} from '@/lib/peer-review';
import { QualityWorkspace } from './QualityWorkspace';

export const revalidate = 0;

interface RawVideoRelation {
  id: number;
  title: string | null;
  video_link: string | null;
  duration_minutes: number | null;
  duration_seconds: number | null;
  projects: { course_name: string | null } | { course_name: string | null }[] | null;
}

function unwrapVideoRelation(raw: RawVideoRelation | RawVideoRelation[] | null) {
  const v = Array.isArray(raw) ? raw[0] : raw;
  const p = Array.isArray(v?.projects) ? v?.projects[0] : v?.projects;
  return {
    title: v?.title ?? 'Untitled video',
    video_link: v?.video_link ?? null,
    duration_minutes: v?.duration_minutes ?? null,
    duration_seconds: v?.duration_seconds ?? null,
    course_name: p?.course_name ?? 'Course',
  };
}

export default async function QualityPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string }>;
}) {
  const supabase = await createClient();
  const resolvedParams = await searchParams;

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/login');

  const [{ data: myProfile }, yearScope] = await Promise.all([
    supabase
      .from('profiles')
      .select('id, full_name, role, default_project_role')
      .eq('id', user.id)
      .single(),
    getYearScope(supabase),
  ]);

  const isAdmin = myProfile?.role === 'Admin';
  const isEditorRole =
    myProfile?.role === 'Digital Content Specialist' &&
    (!myProfile.default_project_role ||
      myProfile.default_project_role === 'Main Editor / Videographer');

  // Load peer review cycles, user's own blind tasks, and anonymized results in parallel.
  // NOTE: Notice `myTasksRes` explicitly does NOT select `editor_id` so the browser
  // never even receives editor IDs on evaluator cards.
  const [cyclesRes, myTasksRes, resultsRes, adminAssignmentsRes, profilesRes] = await Promise.all([
    supabase
      .from('peer_review_cycles')
      .select('*')
      .order('period_start', { ascending: false })
      .order('created_at', { ascending: false }),
    supabase
      .from('peer_review_assignments')
      .select(`
        id, cycle_id, status, video_id,
        score_lighting, score_framing, score_typography_layout, score_sound, score_additional_values,
        notes, submitted_at,
        videos (
          id, title, video_link, duration_minutes, duration_seconds,
          projects ( course_name )
        )
      `)
      .eq('evaluator_id', user.id)
      .order('id', { ascending: true }),
    supabase.rpc('get_peer_review_results', {
      p_cycle_id: null,
      p_include_open: isAdmin,
    }),
    isAdmin
      ? supabase
          .from('peer_review_assignments')
          .select(`
            id, cycle_id, evaluator_id, editor_id, video_id,
            evaluator_group, selection_tier, status,
            score_lighting, score_framing, score_typography_layout, score_sound, score_additional_values,
            notes, submitted_at,
            videos (
              id, title, video_link, duration_minutes, duration_seconds,
              projects ( course_name )
            )
          `)
          .order('id', { ascending: true })
      : Promise.resolve({ data: [], error: null }),
    isAdmin
      ? supabase
          .from('profiles')
          .select('id, full_name, role, default_project_role, is_active')
          .order('full_name')
      : Promise.resolve({ data: [], error: null }),
  ]);

  // Graceful fallback if `db_schema_peer_review.sql` has not been run in Supabase yet
  const migrationMissing =
    cyclesRes.error?.code === '42P01' ||
    cyclesRes.error?.code === 'PGRST205' ||
    myTasksRes.error?.code === '42P01' ||
    resultsRes.error?.code === '42883';

  const cycles: PeerReviewCycle[] = migrationMissing
    ? []
    : ((cyclesRes.data ?? []) as PeerReviewCycle[]);

  const myTasks: BlindPeerReviewTask[] = migrationMissing
    ? []
    : (myTasksRes.data ?? []).map((row) => {
        const meta = unwrapVideoRelation(
          row.videos as unknown as RawVideoRelation | RawVideoRelation[] | null,
        );
        return {
          id: row.id,
          cycle_id: row.cycle_id,
          status: row.status as BlindPeerReviewTask['status'],
          video_id: row.video_id,
          video_title: meta.title,
          video_link: meta.video_link,
          duration_minutes: meta.duration_minutes,
          duration_seconds: meta.duration_seconds,
          course_name: meta.course_name,
          score_lighting: row.score_lighting,
          score_framing: row.score_framing,
          score_typography_layout: row.score_typography_layout,
          score_sound: row.score_sound,
          score_additional_values: row.score_additional_values,
          notes: row.notes,
          submitted_at: row.submitted_at,
        };
      });

  const anonymizedResults: AnonymizedPeerReviewResult[] =
    migrationMissing || resultsRes.error
      ? []
      : ((resultsRes.data ?? []) as AnonymizedPeerReviewResult[]);

  const adminAssignments: AdminPeerReviewAssignment[] =
    migrationMissing || !isAdmin
      ? []
      : (adminAssignmentsRes.data ?? []).map((row) => {
          const meta = unwrapVideoRelation(
            row.videos as unknown as RawVideoRelation | RawVideoRelation[] | null,
          );
          return {
            id: row.id,
            cycle_id: row.cycle_id,
            evaluator_id: row.evaluator_id,
            editor_id: row.editor_id,
            video_id: row.video_id,
            evaluator_group: row.evaluator_group as AdminPeerReviewAssignment['evaluator_group'],
            selection_tier: row.selection_tier,
            status: row.status as AdminPeerReviewAssignment['status'],
            score_lighting: row.score_lighting,
            score_framing: row.score_framing,
            score_typography_layout: row.score_typography_layout,
            score_sound: row.score_sound,
            score_additional_values: row.score_additional_values,
            notes: row.notes,
            submitted_at: row.submitted_at,
            video_title: meta.title,
            video_link: meta.video_link,
            duration_minutes: meta.duration_minutes,
            duration_seconds: meta.duration_seconds,
            course_name: meta.course_name,
          };
        });

  const profiles: PeerReviewProfileOption[] = isAdmin
    ? ((profilesRes.data ?? []) as PeerReviewProfileOption[])
    : [];

  const sortedTerms = [...yearScope.terms].sort((a, b) => b.name.localeCompare(a.name));
  const termOptions = sortedTerms.map((t) => ({
    id: t.id,
    name: t.name,
    yearName: yearScope.termYearName[t.id] ?? null,
  }));

  // Smart default date window for creating a new cycle:
  // Active academic year start → today (capped inside year bounds)
  const bounds = academicYearDateBounds(yearScope.active?.name);
  const todayIso = new Date().toISOString().slice(0, 10);
  const defaultPeriodStart = bounds?.from ?? `${new Date().getFullYear()}-08-01`;
  const defaultPeriodEnd =
    bounds && todayIso >= bounds.from && todayIso <= bounds.to ? todayIso : bounds?.to ?? todayIso;
  const activeYearTerms = sortedTerms.filter((t) => yearScope.activeTermIds.includes(t.id));
  const defaultTerm = activeYearTerms[activeYearTerms.length - 1] ?? sortedTerms[0] ?? null;
  const defaultCycleName = defaultTerm
    ? `Term ${defaultTerm.name} Peer Review`
    : `${yearScope.active?.name ?? new Date().getFullYear()} Peer Review`;

  return (
    <QualityWorkspace
      userId={user.id}
      isAdmin={isAdmin}
      isEditorRole={isEditorRole}
      migrationMissing={migrationMissing}
      initialTab={resolvedParams.tab}
      cycles={cycles}
      myTasks={myTasks}
      anonymizedResults={anonymizedResults}
      adminAssignments={adminAssignments}
      profiles={profiles}
      terms={termOptions}
      defaultPeriodStart={defaultPeriodStart}
      defaultPeriodEnd={defaultPeriodEnd}
      defaultTermId={defaultTerm?.id ?? null}
      defaultCycleName={defaultCycleName}
    />
  );
}
