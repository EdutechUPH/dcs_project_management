'use server';

import { revalidatePath } from 'next/cache';
import { createClient } from '@/lib/supabase/server';
import {
  generatePeerReviewAssignments,
  type CandidateVideoInput,
  type PeerReviewCycleStatus,
} from '@/lib/peer-review';

type ActionResult<T = undefined> =
  | ([T] extends [undefined] ? { ok: true } : { ok: true; data: T })
  | { ok: false; error: string };

async function requireAdmin() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { supabase, user: null, isAdmin: false };

  const { data: profile } = await supabase
    .from('profiles')
    .select('id, role')
    .eq('id', user.id)
    .single();

  return {
    supabase,
    user,
    isAdmin: profile?.role === 'Admin',
  };
}

/** Loads all watchable videos + project metadata + approval timestamps for randomization. */
async function fetchCandidateVideos(
  supabase: Awaited<ReturnType<typeof createClient>>,
): Promise<CandidateVideoInput[]> {
  const [{ data: projectRows, error: projErr }, { data: approvalRows }] = await Promise.all([
    supabase
      .from('projects')
      .select(`
        id, status, term_id, project_type, work_scope,
        project_assignments ( profile_id ),
        videos (
          id, project_id, title, status, main_editor_id,
          duration_minutes, duration_seconds, video_link,
          delivered_at, completed_at, is_ai_video
        )
      `),
    supabase
      .from('video_feedback_log')
      .select('video_id, created_at')
      .eq('status_context', 'Approved'),
  ]);

  if (projErr || !projectRows) {
    throw new Error(projErr?.message || 'Failed to load videos for randomization.');
  }

  const approvedAtByVideo = new Map<number, string>();
  for (const row of approvalRows ?? []) {
    if (!row.created_at) continue;
    const prev = approvedAtByVideo.get(row.video_id);
    if (!prev || row.created_at > prev) {
      approvedAtByVideo.set(row.video_id, row.created_at);
    }
  }

  const candidates: CandidateVideoInput[] = [];

  for (const proj of projectRows as unknown as Array<{
    id: number;
    status: string | null;
    term_id: number | null;
    project_type: string | null;
    work_scope: string[] | null;
    project_assignments: { profile_id: string }[] | null;
    videos: Array<{
      id: number;
      project_id: number;
      title: string;
      status: string;
      main_editor_id: string | null;
      duration_minutes: number | null;
      duration_seconds: number | null;
      video_link: string | null;
      delivered_at?: string | null;
      completed_at?: string | null;
      is_ai_video?: boolean | null;
    }> | null;
  }>) {
    const memberIds = (proj.project_assignments ?? []).map((a) => a.profile_id);
    for (const v of proj.videos ?? []) {
      candidates.push({
        id: v.id,
        project_id: v.project_id,
        title: v.title,
        status: v.status,
        main_editor_id: v.main_editor_id,
        duration_minutes: v.duration_minutes,
        duration_seconds: v.duration_seconds,
        video_link: v.video_link,
        delivered_at: v.delivered_at ?? null,
        completed_at: v.completed_at ?? null,
        is_ai_video: v.is_ai_video ?? false,
        approved_at: approvedAtByVideo.get(v.id) ?? null,
        project_term_id: proj.term_id,
        project_status: proj.status,
        project_type: proj.project_type,
        project_work_scope: proj.work_scope,
        project_member_ids: memberIds,
      });
    }
  }

  return candidates;
}

export interface CreateCyclePayload {
  name: string;
  termId: number | null;
  periodStart: string;
  periodEnd: string;
  dueDate: string | null;
  nonEditorQuota: 1 | 2;
  notes: string | null;
  editorIds: string[];
  nonEditorIds: string[];
}

export async function createPeerReviewCycle(
  payload: CreateCyclePayload,
): Promise<
  ActionResult<{
    cycleId: number;
    totalAssignments: number;
    uniqueVideos: number;
    warnings: string[];
  }>
> {
  const { supabase, user, isAdmin } = await requireAdmin();
  if (!user || !isAdmin) {
    return { ok: false, error: 'Only Admins can create peer review cycles.' };
  }

  const name = payload.name.trim();
  if (!name) return { ok: false, error: 'Please enter a cycle name.' };
  if (!payload.periodStart || !payload.periodEnd) {
    return { ok: false, error: 'Please select both start and end dates for the video completion window.' };
  }
  if (payload.periodEnd < payload.periodStart) {
    return { ok: false, error: 'End date must be on or after the start date.' };
  }
  if (payload.editorIds.length < 2) {
    return { ok: false, error: 'Select at least 2 video editors to run a cross-review cycle.' };
  }

  let candidates: CandidateVideoInput[];
  try {
    candidates = await fetchCandidateVideos(supabase);
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Failed to load candidate videos.' };
  }

  const generated = generatePeerReviewAssignments({
    editorIds: payload.editorIds,
    nonEditorIds: payload.nonEditorIds,
    nonEditorQuota: payload.nonEditorQuota === 2 ? 2 : 1,
    periodStart: payload.periodStart,
    periodEnd: payload.periodEnd,
    termId: payload.termId,
    videos: candidates,
  });

  if (generated.assignments.length === 0) {
    return {
      ok: false,
      error: 'No watchable videos with a video link were found for the selected editors.',
    };
  }

  const { data: cycle, error: cycleErr } = await supabase
    .from('peer_review_cycles')
    .insert({
      name,
      term_id: payload.termId,
      period_start: payload.periodStart,
      period_end: payload.periodEnd,
      due_date: payload.dueDate || null,
      status: 'Draft',
      non_editor_quota: payload.nonEditorQuota === 2 ? 2 : 1,
      notes: payload.notes?.trim() || null,
      created_by: user.id,
    })
    .select('id')
    .single();

  if (cycleErr || !cycle) {
    return { ok: false, error: cycleErr?.message || 'Could not create peer review cycle.' };
  }

  const rowsToInsert = generated.assignments.map((a) => ({
    cycle_id: cycle.id,
    evaluator_id: a.evaluator_id,
    editor_id: a.editor_id,
    video_id: a.video_id,
    evaluator_group: a.evaluator_group,
    selection_tier: a.selection_tier,
    status: 'Pending',
  }));

  const { error: assignErr } = await supabase
    .from('peer_review_assignments')
    .insert(rowsToInsert);

  if (assignErr) {
    // Roll back the empty draft cycle so we never leave orphaned cycles
    await supabase.from('peer_review_cycles').delete().eq('id', cycle.id);
    return { ok: false, error: assignErr.message || 'Could not save randomized assignments.' };
  }

  revalidatePath('/quality');
  revalidatePath('/reports');

  return {
    ok: true,
    data: {
      cycleId: cycle.id,
      totalAssignments: generated.assignments.length,
      uniqueVideos: generated.stats.uniqueVideos,
      warnings: generated.warnings,
    },
  };
}

export async function regenerateCycleAssignments(
  cycleId: number,
): Promise<
  ActionResult<{
    totalAssignments: number;
    uniqueVideos: number;
    warnings: string[];
  }>
> {
  const { supabase, user, isAdmin } = await requireAdmin();
  if (!user || !isAdmin) {
    return { ok: false, error: 'Only Admins can re-roll assignments.' };
  }

  const { data: cycle, error: cycleErr } = await supabase
    .from('peer_review_cycles')
    .select('*')
    .eq('id', cycleId)
    .single();

  if (cycleErr || !cycle) {
    return { ok: false, error: 'Cycle not found.' };
  }
  if (cycle.status !== 'Draft') {
    return { ok: false, error: 'Assignments can only be re-rolled while the cycle is in Draft.' };
  }

  const { data: existingRows, error: existingErr } = await supabase
    .from('peer_review_assignments')
    .select('evaluator_id, editor_id, evaluator_group')
    .eq('cycle_id', cycleId);

  if (existingErr || !existingRows) {
    return { ok: false, error: 'Could not read existing cycle participants.' };
  }

  const editorIds = [
    ...new Set([
      ...existingRows.map((r) => r.editor_id),
      ...existingRows.filter((r) => r.evaluator_group === 'editor').map((r) => r.evaluator_id),
    ]),
  ];
  const nonEditorIds = [
    ...new Set(
      existingRows
        .filter((r) => r.evaluator_group === 'non_editor')
        .map((r) => r.evaluator_id),
    ),
  ];

  let candidates: CandidateVideoInput[];
  try {
    candidates = await fetchCandidateVideos(supabase);
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Failed to load candidate videos.' };
  }

  const generated = generatePeerReviewAssignments({
    editorIds,
    nonEditorIds,
    nonEditorQuota: cycle.non_editor_quota === 2 ? 2 : 1,
    periodStart: cycle.period_start,
    periodEnd: cycle.period_end,
    termId: cycle.term_id,
    videos: candidates,
  });

  if (generated.assignments.length === 0) {
    return { ok: false, error: 'No eligible videos found to re-roll.' };
  }

  const { error: delErr } = await supabase
    .from('peer_review_assignments')
    .delete()
    .eq('cycle_id', cycleId);
  if (delErr) {
    return { ok: false, error: delErr.message || 'Could not clear previous draft assignments.' };
  }

  const { error: insErr } = await supabase.from('peer_review_assignments').insert(
    generated.assignments.map((a) => ({
      cycle_id: cycleId,
      evaluator_id: a.evaluator_id,
      editor_id: a.editor_id,
      video_id: a.video_id,
      evaluator_group: a.evaluator_group,
      selection_tier: a.selection_tier,
      status: 'Pending',
    })),
  );
  if (insErr) {
    return { ok: false, error: insErr.message || 'Could not save new randomized assignments.' };
  }

  revalidatePath('/quality');
  return {
    ok: true,
    data: {
      totalAssignments: generated.assignments.length,
      uniqueVideos: generated.stats.uniqueVideos,
      warnings: generated.warnings,
    },
  };
}

export async function updatePeerReviewCycleStatus(
  cycleId: number,
  nextStatus: PeerReviewCycleStatus,
): Promise<ActionResult> {
  const { supabase, user, isAdmin } = await requireAdmin();
  if (!user || !isAdmin) {
    return { ok: false, error: 'Only Admins can change cycle status.' };
  }

  const updatePayload: { status: PeerReviewCycleStatus; closed_at?: string | null } = {
    status: nextStatus,
  };
  if (nextStatus === 'Closed') {
    updatePayload.closed_at = new Date().toISOString();
  } else if (nextStatus === 'Open') {
    updatePayload.closed_at = null;
  }

  const { error } = await supabase
    .from('peer_review_cycles')
    .update(updatePayload)
    .eq('id', cycleId);

  if (error) {
    return { ok: false, error: error.message || 'Failed to update cycle status.' };
  }

  revalidatePath('/quality');
  revalidatePath('/reports');
  return { ok: true };
}

export async function deletePeerReviewCycle(cycleId: number): Promise<ActionResult> {
  const { supabase, user, isAdmin } = await requireAdmin();
  if (!user || !isAdmin) {
    return { ok: false, error: 'Only Admins can delete cycles.' };
  }

  const { error } = await supabase
    .from('peer_review_cycles')
    .delete()
    .eq('id', cycleId);

  if (error) {
    return { ok: false, error: error.message || 'Failed to delete cycle.' };
  }

  revalidatePath('/quality');
  revalidatePath('/reports');
  return { ok: true };
}

export interface SubmitPeerReviewPayload {
  assignmentId: number;
  score_lighting: number;
  score_framing: number;
  score_typography_layout: number;
  score_sound: number;
  score_additional_values: number;
  notes?: string | null;
}

function validScore(n: unknown): n is number {
  return typeof n === 'number' && Number.isInteger(n) && n >= 1 && n <= 5;
}

export async function submitPeerReview(
  payload: SubmitPeerReviewPayload,
): Promise<ActionResult> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return { ok: false, error: 'You must be signed in to submit a review.' };
  }

  if (
    !validScore(payload.score_lighting) ||
    !validScore(payload.score_framing) ||
    !validScore(payload.score_typography_layout) ||
    !validScore(payload.score_sound) ||
    !validScore(payload.score_additional_values)
  ) {
    return { ok: false, error: 'Please give a 1–5 rating for all five criteria before submitting.' };
  }

  // Verify the assignment belongs to this user and the cycle is Open
  const { data: row, error: fetchErr } = await supabase
    .from('peer_review_assignments')
    .select('id, evaluator_id, cycle_id, peer_review_cycles!inner(status)')
    .eq('id', payload.assignmentId)
    .single();

  if (fetchErr || !row) {
    return { ok: false, error: 'Review assignment not found.' };
  }
  if (row.evaluator_id !== user.id) {
    return { ok: false, error: 'You can only submit reviews assigned to you.' };
  }

  const cycleStatus = (
    row.peer_review_cycles as unknown as { status?: string } | { status?: string }[]
  );
  const resolvedStatus = Array.isArray(cycleStatus) ? cycleStatus[0]?.status : cycleStatus?.status;
  if (resolvedStatus !== 'Open') {
    return { ok: false, error: 'This review cycle is no longer open for submissions.' };
  }

  const { error: updateErr } = await supabase
    .from('peer_review_assignments')
    .update({
      score_lighting: payload.score_lighting,
      score_framing: payload.score_framing,
      score_typography_layout: payload.score_typography_layout,
      score_sound: payload.score_sound,
      score_additional_values: payload.score_additional_values,
      notes: payload.notes?.trim() || null,
      status: 'Submitted',
      submitted_at: new Date().toISOString(),
    })
    .eq('id', payload.assignmentId)
    .eq('evaluator_id', user.id);

  if (updateErr) {
    return { ok: false, error: updateErr.message || 'Could not save your rating.' };
  }

  revalidatePath('/quality');
  revalidatePath('/reports');
  return { ok: true };
}
