// src/app/api/feedback/submit/route.ts
import { NextResponse } from 'next/server';
import { revalidatePath } from 'next/cache';
import { createServiceClient } from '@/lib/supabase/service';

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function parseRating(value: unknown): number | null {
  const num = Number(value);
  if (!Number.isInteger(num) || num < 1 || num > 5) return null;
  return num;
}

export async function POST(request: Request) {
  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json(
      { error: 'Invalid request payload. Please try submitting again.' },
      { status: 400 },
    );
  }

  const submissionUuid =
    typeof body.submissionUuid === 'string' ? body.submissionUuid.trim() : '';
  if (!UUID_REGEX.test(submissionUuid)) {
    return NextResponse.json(
      { error: 'Invalid feedback link. Please refresh the page and try again.' },
      { status: 400 },
    );
  }

  const ratingPreProduction = parseRating(body.rating_pre_production);
  const ratingCommunication = parseRating(body.rating_communication);
  const ratingQuality = parseRating(body.rating_quality);
  const ratingTimeliness = parseRating(body.rating_timeliness);
  const ratingFinalProduct = parseRating(body.rating_final_product);
  const ratingRecommendation = parseRating(body.rating_recommendation);

  if (
    ratingPreProduction === null ||
    ratingCommunication === null ||
    ratingQuality === null ||
    ratingTimeliness === null ||
    ratingFinalProduct === null ||
    ratingRecommendation === null
  ) {
    return NextResponse.json(
      { error: 'Please answer all 6 rating questions (1–5) before submitting.' },
      { status: 400 },
    );
  }

  const submittedAt = new Date().toISOString();
  const submissionData = {
    rating_pre_production: ratingPreProduction,
    rating_communication: ratingCommunication,
    rating_quality: ratingQuality,
    rating_timeliness: ratingTimeliness,
    rating_final_product: ratingFinalProduct,
    rating_recommendation: ratingRecommendation,
    needs_improvement:
      body.needs_improvement === true || body.needs_improvement === 'Yes',
    improvement_aspects:
      typeof body.improvement_aspects === 'string'
        ? body.improvement_aspects.trim()
        : '',
    overall_experience_comments:
      typeof body.overall_experience_comments === 'string'
        ? body.overall_experience_comments.trim()
        : '',
    submitted_at: submittedAt,
  };

  try {
    const supabase = createServiceClient();

    const { data, error } = await supabase
      .from('feedback_submission')
      .update(submissionData)
      .eq('submission_uuid', submissionUuid)
      .select('project_id, slug')
      .single();

    if (error || !data) {
      console.error('Error submitting feedback via API:', error);
      return NextResponse.json(
        { error: 'Could not save your feedback right now. Please try again.' },
        { status: 500 },
      );
    }

    const projectId = data.project_id;
    if (projectId) {
      const [{ data: videos }, { data: deliverables }] = await Promise.all([
        supabase.from('videos').select('status').eq('project_id', projectId),
        supabase.from('project_deliverables').select('status').eq('project_id', projectId),
      ]);

      const videoRows = (videos ?? []) as { status: string }[];
      const delivRows = (deliverables ?? []) as { status: string }[];
      const allVideosDone = videoRows.every(v => v.status === 'Done');
      const allDeliverablesDone = delivRows.every(d => d.status === 'Done');
      if (allVideosDone && allDeliverablesDone) {
        await supabase.from('projects').update({ status: 'Done' }).eq('id', projectId);
      }

      revalidatePath(`/projects/${projectId}`);
      if (data.slug) revalidatePath(`/feedback/${data.slug}`);
      revalidatePath(`/feedback/${submissionUuid}`);
      revalidatePath('/');
      revalidatePath('/analytics');
    }

    return NextResponse.json({ ok: true, submittedAt });
  } catch (err) {
    console.error('Unexpected error submitting feedback via API:', err);
    return NextResponse.json(
      { error: 'Something went wrong while saving your feedback. Please try again.' },
      { status: 500 },
    );
  }
}
