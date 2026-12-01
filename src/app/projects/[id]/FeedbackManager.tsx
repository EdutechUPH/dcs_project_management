'use client';

import { useState, useTransition, useEffect } from 'react';
import {
  Check,
  CheckCircle2,
  Copy,
  Link2,
  MessageSquare,
  RefreshCw,
  Star,
} from 'lucide-react';
import { toast } from 'sonner';
import { requestFeedback } from './actions';
import { type ProjectDeliverable, type Video } from '@/lib/types';
import { type ProjectCategory } from '@/lib/project-categories';
import { formatDate } from '@/lib/dates';
import { cn } from '@/lib/utils';
import {
  BRAND_BUTTON_CLASS,
  FIELD_INPUT_CLASS,
  FormSectionCard,
} from '@/components/projects/FormPrimitives';

type FeedbackSubmissionDetail = {
  submission_uuid?: string | null;
  slug?: string | null;
  submitted_at?: string | null;
  rating_pre_production?: number | null;
  rating_communication?: number | null;
  rating_quality?: number | null;
  rating_timeliness?: number | null;
  rating_final_product?: number | null;
  rating_recommendation?: number | null;
  overall_experience_comments?: string | null;
  needs_improvement?: boolean | null;
  improvement_aspects?: string | null;
} | null;

type FeedbackManagerProps = {
  projectId: number;
  projectCategory?: ProjectCategory;
  feedbackSubmission: FeedbackSubmissionDetail;
  videos: Video[];
  deliverables?: ProjectDeliverable[];
};

export default function FeedbackManager({
  projectId,
  projectCategory = 'Course Video',
  feedbackSubmission,
  videos,
  deliverables = [],
}: FeedbackManagerProps) {
  const isCourseVideo = projectCategory === 'Course Video';
  const sectionTitle = isCourseVideo ? 'Lecturer Feedback' : 'Client / Unit Feedback';
  const audienceLabel = isCourseVideo ? 'lecturer' : 'client';
  const [uuid, setUuid] = useState(feedbackSubmission?.submission_uuid || null);
  const [slug, setSlug] = useState(feedbackSubmission?.slug || null);
  const [error, setError] = useState('');
  const [copied, setCopied] = useState(false);
  const [isPending, startTransition] = useTransition();
  const [feedbackLink, setFeedbackLink] = useState('');

  useEffect(() => {
    if (slug) {
      setFeedbackLink(`${window.location.origin}/feedback/${slug}`);
    } else if (uuid) {
      setFeedbackLink(`${window.location.origin}/feedback/${uuid}`);
    }
  }, [uuid, slug]);

  const handleRequestFeedback = () => {
    setError('');

    const reviewableVideos = videos.filter(v => ['Review', 'Done'].includes(v.status));
    const reviewableDeliverables = deliverables.filter(d => ['Review', 'Done'].includes(d.status));
    const hasTrackedItems = videos.length > 0 || deliverables.length > 0;

    if (hasTrackedItems && reviewableVideos.length === 0 && reviewableDeliverables.length === 0) {
      const msg =
        videos.length === 0
          ? 'Cannot request review yet. Move at least one deliverable to Review or Done first.'
          : 'Cannot request review. No videos or deliverables are ready for review yet.';
      toast.error(msg);
      setError(msg);
      return;
    }

    const incompleteVideos = reviewableVideos.filter(
      v =>
        !v.video_link || ((v.duration_minutes || 0) === 0 && (v.duration_seconds || 0) === 0),
    );

    if (incompleteVideos.length > 0) {
      const titles = incompleteVideos.map(v => v.title).join(', ');
      const msg = `Cannot request review. The following completed videos are missing a link or duration: ${titles}`;
      toast.error(msg);
      setError(msg);
      return;
    }

    startTransition(async () => {
      const result = await requestFeedback(projectId);
      if (result.error) {
        setError(result.error);
        toast.error(result.error);
      } else {
        if (result.uuid) setUuid(result.uuid);
        if (result.slug) setSlug(result.slug);
        toast.success('Feedback link generated!');
      }
    });
  };

  const copyToClipboard = () => {
    if (!feedbackLink) return;
    navigator.clipboard.writeText(feedbackLink);
    setCopied(true);
    toast.success('Feedback link copied to clipboard');
    setTimeout(() => setCopied(false), 2000);
  };

  const renderStars = (rating: number) => (
    <div className="flex items-center gap-0.5 text-amber-500">
      {[...Array(5)].map((_, i) => (
        <Star
          key={i}
          className={cn(
            'h-3.5 w-3.5',
            i < rating ? 'fill-amber-400 text-amber-400' : 'text-slate-200',
          )}
        />
      ))}
    </div>
  );

  const isSubmitted = Boolean(feedbackSubmission?.submitted_at);

  if (isSubmitted) {
    return (
      <FormSectionCard
        icon={<CheckCircle2 className="h-4.5 w-4.5" />}
        title={sectionTitle}
        description={`Submitted on ${formatDate(feedbackSubmission?.submitted_at)}`}
        accent="emerald"
        compact
        badge="Received"
      >
        {feedbackSubmission?.rating_quality !== undefined ? (
          <div className="space-y-4 text-sm">
            <div className="divide-y divide-slate-100 rounded-xl border border-slate-200/80 bg-slate-50/60">
              {[
                { label: 'Pre-Production', val: feedbackSubmission.rating_pre_production },
                { label: 'Communication', val: feedbackSubmission.rating_communication },
                { label: 'Quality', val: feedbackSubmission.rating_quality },
                { label: 'Timeliness', val: feedbackSubmission.rating_timeliness },
                { label: 'Final Product', val: feedbackSubmission.rating_final_product },
                { label: 'Recommendation', val: feedbackSubmission.rating_recommendation },
              ].map(row => (
                <div
                  key={row.label}
                  className="flex items-center justify-between px-3.5 py-2"
                >
                  <span className="text-slate-700">{row.label}</span>
                  {renderStars(row.val || 0)}
                </div>
              ))}
            </div>

            {feedbackSubmission.overall_experience_comments && (
              <div className="rounded-xl border border-emerald-200/80 bg-emerald-50/50 p-3.5">
                <p className="mb-1 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-emerald-800">
                  <MessageSquare className="h-3.5 w-3.5" />
                  Comments
                </p>
                <p className="whitespace-pre-wrap text-sm italic leading-relaxed text-slate-700">
                  &ldquo;{feedbackSubmission.overall_experience_comments}&rdquo;
                </p>
              </div>
            )}

            {feedbackSubmission.needs_improvement && (
              <div className="rounded-xl border border-red-200 bg-red-50 p-3.5 text-xs text-red-800">
                <strong className="mb-1 block font-semibold">Needs Improvement:</strong>
                <p className="whitespace-pre-wrap">{feedbackSubmission.improvement_aspects}</p>
              </div>
            )}
          </div>
        ) : (
          <p className="text-sm text-slate-500">
            Feedback details unavailable. Please check database.
          </p>
        )}
      </FormSectionCard>
    );
  }

  const hasVideoRevision = videos.some(
    v => v.status === 'Video Editing' && Boolean(v.revision_notes),
  );
  const hasDeliverableRevision = deliverables.some(
    d => d.status === 'In Progress' && Boolean(d.revision_notes),
  );
  const hasRevisionRequest = hasVideoRevision || hasDeliverableRevision;

  return (
    <div className="space-y-6">
      {hasRevisionRequest && (
        <div className="rounded-2xl border border-amber-300/90 bg-amber-50/90 p-5 shadow-sm">
          <div className="flex items-start gap-3">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-amber-200 bg-white text-amber-600">
              <RefreshCw className="h-4.5 w-4.5" />
            </span>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-[15px] font-semibold text-amber-950">
                  {hasDeliverableRevision && !hasVideoRevision
                    ? 'Awaiting Deliverable Revision'
                    : 'Awaiting Revision'}
                </h3>
                <span className="rounded-full bg-amber-200/80 px-2 py-0.5 text-[11px] font-semibold text-amber-900">
                  Review Received
                </span>
              </div>
              <p className="mt-1 text-sm text-amber-900/80">
                The {audienceLabel} requested revisions. Check the highlighted notes in the{' '}
                {hasDeliverableRevision && !hasVideoRevision ? 'deliverables list' : 'items list'}.
              </p>
            </div>
          </div>
        </div>
      )}

      <FormSectionCard
        icon={<MessageSquare className="h-4.5 w-4.5" />}
        title={sectionTitle}
        accent="brand"
        compact
        badge={uuid ? 'Pending' : undefined}
      >
        {feedbackLink ? (
          <div className="space-y-3">
            <p className="text-sm text-slate-600">
              Share this secure review &amp; feedback link with the {audienceLabel}:
            </p>
            <div className="relative">
              <Link2
                aria-hidden
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
              />
              <input
                type="text"
                readOnly
                value={feedbackLink}
                className={cn(FIELD_INPUT_CLASS, 'bg-slate-50 pl-9 text-sm text-slate-700')}
              />
            </div>
            <button
              type="button"
              onClick={copyToClipboard}
              className={cn(
                'inline-flex w-full items-center justify-center gap-2 rounded-lg border px-4 py-2.5 text-sm font-semibold transition-colors',
                copied
                  ? 'border-emerald-300 bg-emerald-50 text-emerald-800'
                  : 'border-slate-300 bg-white text-slate-800 hover:border-[var(--brand-border)] hover:bg-[var(--brand-soft)] hover:text-[color:var(--brand-ink)]',
              )}
            >
              {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
              {copied ? 'Link Copied' : 'Copy Link'}
            </button>
          </div>
        ) : (
          <div className="space-y-3">
            <p className="text-sm text-slate-600">
              Generate a unique review &amp; satisfaction survey link for the {audienceLabel}.
            </p>
            <button
              type="button"
              onClick={handleRequestFeedback}
              disabled={isPending}
              className={cn(BRAND_BUTTON_CLASS, 'w-full py-2.5 text-sm')}
            >
              {isPending ? 'Generating…' : 'Generate Feedback Link'}
            </button>
            {error && (
              <p className="rounded-lg border border-red-200 bg-red-50 p-2.5 text-xs font-medium text-red-700">
                {error}
              </p>
            )}
          </div>
        )}
      </FormSectionCard>
    </div>
  );
}
