// src/app/feedback/[slug]/actions.ts
'use server';

import { createServiceClient } from '@/lib/supabase/service';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';

type FormState = {
  message: string;
};

async function resolveExternalReviewer(
  supabase: ReturnType<typeof createServiceClient>,
  projectId: number,
  explicitName?: string | null,
): Promise<string> {
  if (explicitName?.trim()) return explicitName.trim();
  const { data: project } = await supabase
    .from('projects')
    .select('requester_name, lecturers(name)')
    .eq('id', projectId)
    .single();
  const rawLecturers = project?.lecturers as unknown as
    | { name?: string | null }
    | { name?: string | null }[]
    | null
    | undefined;
  const lec = Array.isArray(rawLecturers) ? rawLecturers[0] : rawLecturers;
  return lec?.name?.trim() || project?.requester_name?.trim() || 'Reviewer';
}

export async function submitFeedback(
  submissionUuid: string,
  prevState: FormState,
  formData: FormData,
): Promise<FormState> {
  // Service role client because lecturers/unit requesters are unauthenticated external users.
  const supabase = createServiceClient();

  const submissionData = {
    rating_pre_production: Number(formData.get('rating_pre_production')),
    rating_communication: Number(formData.get('rating_communication')),
    rating_quality: Number(formData.get('rating_quality')),
    rating_timeliness: Number(formData.get('rating_timeliness')),
    rating_final_product: Number(formData.get('rating_final_product')),
    rating_recommendation: Number(formData.get('rating_recommendation')),
    needs_improvement: formData.get('needs_improvement') === 'Yes',
    improvement_aspects: ((formData.get('improvement_aspects') as string | null) ?? '').trim(),
    overall_experience_comments: ((formData.get('overall_experience_comments') as string | null) ?? '').trim(),
    submitted_at: new Date().toISOString(),
  };

  const ratings = [
    submissionData.rating_pre_production,
    submissionData.rating_communication,
    submissionData.rating_quality,
    submissionData.rating_timeliness,
    submissionData.rating_final_product,
    submissionData.rating_recommendation,
  ];
  if (ratings.some(r => Number.isNaN(r) || r === 0)) {
    return { message: 'Please answer all rating questions (1–5).' };
  }

  const { data, error } = await supabase
    .from('feedback_submission')
    .update(submissionData)
    .eq('submission_uuid', submissionUuid)
    .select('project_id, slug')
    .single();

  if (error || !data) {
    console.error('Error submitting feedback:', error);
    return { message: 'Database Error: Could not submit feedback.' };
  }

  const projectId = data.project_id;

  if (projectId) {
    const { data: videos } = await supabase
      .from('videos')
      .select('status')
      .eq('project_id', projectId);

    const allVideosDone =
      videos && videos.length > 0 && videos.every((v: { status: string }) => v.status === 'Done');
    if (allVideosDone) {
      await supabase.from('projects').update({ status: 'Done' }).eq('id', projectId);
    }

    revalidatePath(`/projects/${projectId}`);
    if (data.slug) revalidatePath(`/feedback/${data.slug}`);
    revalidatePath(`/feedback/${submissionUuid}`);
    revalidatePath('/');
    revalidatePath('/analytics');
  }

  redirect('/feedback/thank-you');
}

export async function externalApproveVideo(
  uuid: string,
  videoId: number,
  reviewerName?: string | null,
) {
  const supabase = createServiceClient();

  const { data: submission } = await supabase
    .from('feedback_submission')
    .select('project_id, slug')
    .eq('submission_uuid', uuid)
    .single();
  if (!submission?.project_id) return false;

  const authorName = await resolveExternalReviewer(supabase, submission.project_id, reviewerName);

  const logAttempt = await supabase.from('video_feedback_log').insert({
    video_id: videoId,
    feedback_text: `Video approved by ${authorName}.`,
    status_context: 'Approved',
    author_type: 'lecturer',
    author_name: authorName,
    visibility: 'external',
  });

  if (logAttempt.error?.code === '42703' || logAttempt.error?.code === 'PGRST204') {
    await supabase.from('video_feedback_log').insert({
      video_id: videoId,
      feedback_text: `Video approved by ${authorName}.`,
      status_context: 'Approved',
    });
  }

  const updateAttempt = await supabase
    .from('videos')
    .update({
      status: 'Done',
      revision_notes: null,
      revision_source: null,
      revision_author_name: null,
    })
    .eq('id', videoId)
    .eq('project_id', submission.project_id);

  const error =
    updateAttempt.error?.code === '42703' || updateAttempt.error?.code === 'PGRST204'
      ? (
          await supabase
            .from('videos')
            .update({ status: 'Done', revision_notes: null })
            .eq('id', videoId)
            .eq('project_id', submission.project_id)
        ).error
      : updateAttempt.error;

  if (error) {
    console.error('Error approving video:', error);
    return false;
  }

  revalidatePath(`/feedback/${uuid}`);
  if (submission.slug) revalidatePath(`/feedback/${submission.slug}`);
  revalidatePath(`/projects/${submission.project_id}`);
  revalidatePath('/my-projects');
  revalidatePath('/');
  return true;
}

export async function externalRequestRevision(
  uuid: string,
  videoId: number,
  notes: string,
  reviewerName?: string | null,
) {
  const cleanNotes = notes.trim();
  if (!cleanNotes) return false;

  const supabase = createServiceClient();

  const { data: submission } = await supabase
    .from('feedback_submission')
    .select('project_id, slug')
    .eq('submission_uuid', uuid)
    .single();
  if (!submission?.project_id) return false;

  const authorName = await resolveExternalReviewer(supabase, submission.project_id, reviewerName);

  const logAttempt = await supabase.from('video_feedback_log').insert({
    video_id: videoId,
    feedback_text: cleanNotes,
    status_context: 'Revision Requested',
    author_type: 'lecturer',
    author_name: authorName,
    visibility: 'external',
  });

  if (logAttempt.error?.code === '42703' || logAttempt.error?.code === 'PGRST204') {
    await supabase.from('video_feedback_log').insert({
      video_id: videoId,
      feedback_text: cleanNotes,
      status_context: 'Revision Requested',
    });
  }

  const updateAttempt = await supabase
    .from('videos')
    .update({
      status: 'Video Editing',
      revision_notes: cleanNotes,
      revision_source: 'lecturer',
      revision_author_name: authorName,
    })
    .eq('id', videoId)
    .eq('project_id', submission.project_id);

  const error =
    updateAttempt.error?.code === '42703' || updateAttempt.error?.code === 'PGRST204'
      ? (
          await supabase
            .from('videos')
            .update({ status: 'Video Editing', revision_notes: cleanNotes })
            .eq('id', videoId)
            .eq('project_id', submission.project_id)
        ).error
      : updateAttempt.error;

  if (error) {
    console.error('Error requesting revision:', error);
    return false;
  }

  revalidatePath(`/feedback/${uuid}`);
  if (submission.slug) revalidatePath(`/feedback/${submission.slug}`);
  revalidatePath(`/projects/${submission.project_id}`);
  revalidatePath('/my-projects');
  revalidatePath('/');
  return true;
}

export async function getExternalVideoFeedbackHistory(uuid: string, videoId: number) {
  const supabase = createServiceClient();

  const { data: submission } = await supabase
    .from('feedback_submission')
    .select('project_id')
    .eq('submission_uuid', uuid)
    .single();

  if (!submission) return [];

  const { data: video } = await supabase
    .from('videos')
    .select('id')
    .eq('id', videoId)
    .eq('project_id', submission.project_id)
    .single();

  if (!video) return [];

  // Only return external-visible logs so internal ID-to-editor QC notes never appear publicly.
  const withVisibility = await supabase
    .from('video_feedback_log')
    .select('id, video_id, feedback_text, created_at, status_context, author_type, author_name, visibility')
    .eq('video_id', videoId)
    .neq('visibility', 'internal')
    .order('created_at', { ascending: false });

  if (withVisibility.error?.code === '42703') {
    const fallback = await supabase
      .from('video_feedback_log')
      .select('id, video_id, feedback_text, created_at, status_context')
      .eq('video_id', videoId)
      .order('created_at', { ascending: false });
    return fallback.data ?? [];
  }

  if (withVisibility.error) {
    console.error('Error fetching feedback history:', withVisibility.error);
    return [];
  }
  return withVisibility.data ?? [];
}

/**
 * External client/unit approval for a non-video deliverable on `/feedback/[slug]`.
 */
export async function externalApproveDeliverable(
  uuid: string,
  deliverableId: number,
  reviewerName?: string | null,
) {
  const supabase = createServiceClient();

  const { data: submission } = await supabase
    .from('feedback_submission')
    .select('project_id, slug')
    .eq('submission_uuid', uuid)
    .single();
  if (!submission?.project_id) return false;

  const authorName = await resolveExternalReviewer(supabase, submission.project_id, reviewerName);

  // Best-effort audit log (table is optional until db_schema_non_video_parity.sql is applied)
  await supabase.from('deliverable_feedback_log').insert({
    deliverable_id: deliverableId,
    feedback_text: `Deliverable approved by ${authorName}.`,
    status_context: 'Approved',
    author_type: 'lecturer',
    author_name: authorName,
    visibility: 'external',
  });

  const updateAttempt = await supabase
    .from('project_deliverables')
    .update({
      status: 'Done',
      revision_notes: null,
      revision_source: null,
      revision_author_name: null,
    })
    .eq('id', deliverableId)
    .eq('project_id', submission.project_id);

  const error =
    updateAttempt.error?.code === '42703' || updateAttempt.error?.code === 'PGRST204'
      ? (
          await supabase
            .from('project_deliverables')
            .update({ status: 'Done' })
            .eq('id', deliverableId)
            .eq('project_id', submission.project_id)
        ).error
      : updateAttempt.error;

  if (error) {
    console.error('Error approving deliverable:', error);
    return false;
  }

  revalidatePath(`/feedback/${uuid}`);
  if (submission.slug) revalidatePath(`/feedback/${submission.slug}`);
  revalidatePath(`/projects/${submission.project_id}`);
  revalidatePath('/my-projects');
  revalidatePath('/workload');
  revalidatePath('/');
  return true;
}

/**
 * External client/unit revision request for a non-video deliverable on `/feedback/[slug]`.
 */
export async function externalRequestDeliverableRevision(
  uuid: string,
  deliverableId: number,
  notes: string,
  reviewerName?: string | null,
) {
  const cleanNotes = notes.trim();
  if (!cleanNotes) return false;

  const supabase = createServiceClient();

  const { data: submission } = await supabase
    .from('feedback_submission')
    .select('project_id, slug')
    .eq('submission_uuid', uuid)
    .single();
  if (!submission?.project_id) return false;

  const authorName = await resolveExternalReviewer(supabase, submission.project_id, reviewerName);

  await supabase.from('deliverable_feedback_log').insert({
    deliverable_id: deliverableId,
    feedback_text: cleanNotes,
    status_context: 'Revision Requested',
    author_type: 'lecturer',
    author_name: authorName,
    visibility: 'external',
  });

  const updateAttempt = await supabase
    .from('project_deliverables')
    .update({
      status: 'In Progress',
      revision_notes: cleanNotes,
      revision_source: 'lecturer',
      revision_author_name: authorName,
    })
    .eq('id', deliverableId)
    .eq('project_id', submission.project_id);

  let error = updateAttempt.error;
  if (error?.code === '42703' || error?.code === 'PGRST204') {
    // Pre-migration fallback: still move back to In Progress & append note to `notes`
    const { data: cur } = await supabase
      .from('project_deliverables')
      .select('notes')
      .eq('id', deliverableId)
      .eq('project_id', submission.project_id)
      .single();
    const mergedNote = cur?.notes
      ? `${cur.notes}\n\n[Revision — ${authorName}]: ${cleanNotes}`
      : `[Revision — ${authorName}]: ${cleanNotes}`;
    const retry = await supabase
      .from('project_deliverables')
      .update({ status: 'In Progress', notes: mergedNote })
      .eq('id', deliverableId)
      .eq('project_id', submission.project_id);
    error = retry.error;
  }

  if (error) {
    console.error('Error requesting deliverable revision:', error);
    return false;
  }

  revalidatePath(`/feedback/${uuid}`);
  if (submission.slug) revalidatePath(`/feedback/${submission.slug}`);
  revalidatePath(`/projects/${submission.project_id}`);
  revalidatePath('/my-projects');
  revalidatePath('/workload');
  revalidatePath('/');
  return true;
}

export async function getExternalDeliverableFeedbackHistory(
  uuid: string,
  deliverableId: number,
) {
  const supabase = createServiceClient();

  const { data: submission } = await supabase
    .from('feedback_submission')
    .select('project_id')
    .eq('submission_uuid', uuid)
    .single();
  if (!submission) return [];

  const { data: deliverable } = await supabase
    .from('project_deliverables')
    .select('id')
    .eq('id', deliverableId)
    .eq('project_id', submission.project_id)
    .single();
  if (!deliverable) return [];

  const res = await supabase
    .from('deliverable_feedback_log')
    .select(
      'id, deliverable_id, feedback_text, created_at, status_context, author_type, author_name, visibility',
    )
    .eq('deliverable_id', deliverableId)
    .neq('visibility', 'internal')
    .order('created_at', { ascending: false });

  if (res.error) return [];
  return res.data ?? [];
}
