// src/app/feedback/[slug]/page.tsx
import { createServiceClient } from '@/lib/supabase/service';
import { notFound } from 'next/navigation';
import FeedbackDashboard from './FeedbackDashboard';
import {
  type DeliverableFeedbackLog,
  type Project,
  type ProjectDeliverable,
  type VideoFeedbackLog,
} from '@/lib/types';

export const revalidate = 0;

export default async function FeedbackPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  // Public unauthenticated review portal — service client scoped strictly to the resolved slug/UUID.
  const supabase = createServiceClient();
  const { slug } = await params;

  let submissionUuid = '';
  let projectId: number | null = null;
  let submittedAt: string | null = null;

  const { data: submissionBySlug } = await supabase
    .from('feedback_submission')
    .select('project_id, submission_uuid, submitted_at')
    .eq('slug', slug)
    .maybeSingle();

  if (submissionBySlug) {
    submissionUuid = submissionBySlug.submission_uuid;
    projectId = submissionBySlug.project_id;
    submittedAt = submissionBySlug.submitted_at ?? null;
  } else {
    const { data: submissionByUuid } = await supabase
      .from('feedback_submission')
      .select('project_id, submission_uuid, submitted_at')
      .eq('submission_uuid', slug)
      .maybeSingle();

    if (submissionByUuid) {
      submissionUuid = submissionByUuid.submission_uuid;
      projectId = submissionByUuid.project_id;
      submittedAt = submissionByUuid.submitted_at ?? null;
    }
  }

  if (!projectId || !submissionUuid) {
    notFound();
  }

  const { data: project, error: projectError } = await supabase
    .from('projects')
    .select(`
      id,
      course_name,
      project_category,
      requester_name,
      lecturers(name),
      faculties(name),
      videos(*)
    `)
    .eq('id', projectId)
    .order('position', { foreignTable: 'videos', ascending: true })
    .order('id', { foreignTable: 'videos', ascending: true })
    .single();

  if (projectError || !project) {
    notFound();
  }

  const videoIds = ((project.videos ?? []) as { id: number }[]).map(v => v.id);
  const externalLogsByVideo: Record<number, VideoFeedbackLog[]> = {};

  if (videoIds.length > 0) {
    // Only fetch external-visible logs so internal ID-to-editor notes never leak publicly.
    const logsRes = await supabase
      .from('video_feedback_log')
      .select('id, video_id, feedback_text, created_at, status_context, author_type, author_name, visibility')
      .in('video_id', videoIds)
      .neq('visibility', 'internal')
      .order('created_at', { ascending: false });

    const rows: VideoFeedbackLog[] =
      logsRes.error?.code === '42703'
        ? (((
            await supabase
              .from('video_feedback_log')
              .select('id, video_id, feedback_text, created_at, status_context')
              .in('video_id', videoIds)
              .order('created_at', { ascending: false })
          ).data ?? []) as VideoFeedbackLog[])
        : ((logsRes.data ?? []) as VideoFeedbackLog[]);

    for (const log of rows) {
      if (log.visibility === 'internal' || log.author_type === 'id' || log.author_type === 'admin') {
        continue;
      }
      if (!externalLogsByVideo[log.video_id]) externalLogsByVideo[log.video_id] = [];
      externalLogsByVideo[log.video_id].push(log);
    }
  }

  const deliverablesRes = await supabase
    .from('project_deliverables')
    .select('*')
    .eq('project_id', projectId)
    .order('position', { ascending: true })
    .order('id', { ascending: true });

  const deliverables: ProjectDeliverable[] = deliverablesRes.error
    ? []
    : ((deliverablesRes.data ?? []) as ProjectDeliverable[]);

  const deliverableIds = deliverables.map(d => d.id);
  const externalLogsByDeliverable: Record<number, DeliverableFeedbackLog[]> = {};

  if (deliverableIds.length > 0) {
    const dLogsRes = await supabase
      .from('deliverable_feedback_log')
      .select(
        'id, deliverable_id, feedback_text, created_at, status_context, author_type, author_name, visibility',
      )
      .in('deliverable_id', deliverableIds)
      .neq('visibility', 'internal')
      .order('created_at', { ascending: false });

    if (!dLogsRes.error && dLogsRes.data) {
      for (const log of dLogsRes.data as DeliverableFeedbackLog[]) {
        if (log.visibility === 'internal' || log.author_type === 'id' || log.author_type === 'admin') {
          continue;
        }
        if (!externalLogsByDeliverable[log.deliverable_id]) {
          externalLogsByDeliverable[log.deliverable_id] = [];
        }
        externalLogsByDeliverable[log.deliverable_id].push(log);
      }
    }
  }

  return (
    <FeedbackDashboard
      project={project as unknown as Project}
      submissionUuid={submissionUuid}
      submittedAt={submittedAt}
      initialExternalLogs={externalLogsByVideo}
      initialDeliverables={deliverables}
      initialDeliverableLogs={externalLogsByDeliverable}
    />
  );
}
