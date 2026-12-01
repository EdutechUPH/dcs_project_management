// src/app/feedback/[slug]/FeedbackDashboard.tsx
'use client';

import { useState } from 'react';
import { toast } from 'sonner';
import { format } from 'date-fns';
import {
  AlertCircle,
  ArrowDown,
  CheckCircle2,
  Clock,
  ExternalLink,
  History as HistoryIcon,
  Layers,
  Loader2,
  MessageSquare,
  PlayCircle,
  Send,
} from 'lucide-react';
import {
  type DeliverableFeedbackLog,
  type Project,
  type ProjectDeliverable,
  type Video,
  type VideoFeedbackLog,
} from '@/lib/types';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Textarea } from '@/components/ui/textarea';
import { cn } from '@/lib/utils';
import {
  externalApproveDeliverable,
  externalApproveVideo,
  externalRequestDeliverableRevision,
  externalRequestRevision,
  getExternalDeliverableFeedbackHistory,
  getExternalVideoFeedbackHistory,
} from './actions';
import FeedbackSurveyForm from './FeedbackSurveyForm';

type DashboardProps = {
  project: Project;
  submissionUuid: string;
  submittedAt: string | null;
  initialExternalLogs: Record<number, VideoFeedbackLog[]>;
  initialDeliverables?: ProjectDeliverable[];
  initialDeliverableLogs?: Record<number, DeliverableFeedbackLog[]>;
};

export default function FeedbackDashboard({
  project,
  submissionUuid,
  submittedAt,
  initialExternalLogs,
  initialDeliverables = [],
  initialDeliverableLogs = {},
}: DashboardProps) {
  const [videos, setVideos] = useState<Video[]>(project.videos || []);
  const [deliverables, setDeliverables] = useState<ProjectDeliverable[]>(initialDeliverables);
  const [submittedAtState, setSubmittedAtState] = useState<string | null>(submittedAt);
  const [historyLogs, setHistoryLogs] =
    useState<Record<number, VideoFeedbackLog[]>>(initialExternalLogs);
  const [deliverableHistoryLogs, setDeliverableHistoryLogs] =
    useState<Record<number, DeliverableFeedbackLog[]>>(initialDeliverableLogs);
  const [expandedHistory, setExpandedHistory] = useState<Record<number, boolean>>({});
  const [loadingHistory, setLoadingHistory] = useState<Record<number, boolean>>({});
  const [expandedDelivHistory, setExpandedDelivHistory] = useState<Record<number, boolean>>({});
  const [loadingDelivHistory, setLoadingDelivHistory] = useState<Record<number, boolean>>({});

  const [selectedVideo, setSelectedVideo] = useState<Video | null>(null);
  const [selectedDeliverable, setSelectedDeliverable] = useState<ProjectDeliverable | null>(null);
  const [revisionNote, setRevisionNote] = useState('');
  const [reviewerNameInput, setReviewerNameInput] = useState('');
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const lecturerName =
    project.lecturers && typeof project.lecturers === 'object' && 'name' in project.lecturers
      ? (project.lecturers as { name: string }).name
      : null;
  const requesterLabel = lecturerName || project.requester_name || null;
  const isCourseProject = !project.project_category || project.project_category === 'Course Video';

  const visibleVideos = videos.filter(v => ['Review', 'Done', 'Video Editing'].includes(v.status));
  const visibleDeliverables = deliverables.filter(
    d =>
      d.status === 'Review' ||
      d.status === 'Done' ||
      (d.status === 'In Progress' && Boolean(d.revision_notes)),
  );
  const doneVideos = videos.filter(v => v.status === 'Done').length;
  const doneDeliverables = deliverables.filter(d => d.status === 'Done').length;
  const totalItems = videos.length + deliverables.length;
  const doneItems = doneVideos + doneDeliverables;
  const allApproved =
    totalItems === 0 || (doneVideos === videos.length && doneDeliverables === deliverables.length);
  const inReviewCount =
    videos.filter(v => v.status === 'Review').length +
    deliverables.filter(d => d.status === 'Review').length;
  const hasVideos = videos.length > 0;
  const hasDeliverables = deliverables.length > 0;
  const itemLabelPlural =
    hasVideos && !hasDeliverables
      ? 'videos'
      : !hasVideos && hasDeliverables
        ? 'deliverables'
        : 'items';

  const refreshHistory = async (videoId: number) => {
    setLoadingHistory(prev => ({ ...prev, [videoId]: true }));
    const data = await getExternalVideoFeedbackHistory(submissionUuid, videoId);
    setHistoryLogs(prev => ({ ...prev, [videoId]: (data as VideoFeedbackLog[]) || [] }));
    setLoadingHistory(prev => ({ ...prev, [videoId]: false }));
  };

  const refreshDeliverableHistory = async (deliverableId: number) => {
    setLoadingDelivHistory(prev => ({ ...prev, [deliverableId]: true }));
    const data = await getExternalDeliverableFeedbackHistory(submissionUuid, deliverableId);
    setDeliverableHistoryLogs(prev => ({
      ...prev,
      [deliverableId]: (data as DeliverableFeedbackLog[]) || [],
    }));
    setLoadingDelivHistory(prev => ({ ...prev, [deliverableId]: false }));
  };

  const toggleHistory = (videoId: number) => {
    const nextOpen = !expandedHistory[videoId];
    setExpandedHistory(prev => ({ ...prev, [videoId]: nextOpen }));
    if (nextOpen && !historyLogs[videoId]) {
      refreshHistory(videoId);
    }
  };

  const toggleDeliverableHistory = (deliverableId: number) => {
    const nextOpen = !expandedDelivHistory[deliverableId];
    setExpandedDelivHistory(prev => ({ ...prev, [deliverableId]: nextOpen }));
    if (nextOpen && !deliverableHistoryLogs[deliverableId]) {
      refreshDeliverableHistory(deliverableId);
    }
  };

  const handleApprove = async (video: Video) => {
    if (!confirm(`Approve "${video.title}" as final?`)) return;
    setIsSubmitting(true);
    const updated = await externalApproveVideo(
      submissionUuid,
      video.id,
      reviewerNameInput.trim() || requesterLabel,
    );
    if (updated) {
      setVideos(prev =>
        prev.map(v =>
          v.id === video.id
            ? { ...v, status: 'Done', revision_notes: null, revision_source: null }
            : v,
        ),
      );
      await refreshHistory(video.id);
      toast.success('Video approved!');
    } else {
      toast.error('Failed to approve video. Please try again.');
    }
    setIsSubmitting(false);
  };

  const handleApproveDeliverable = async (item: ProjectDeliverable) => {
    if (!confirm(`Approve "${item.title}" as final?`)) return;
    setIsSubmitting(true);
    const updated = await externalApproveDeliverable(
      submissionUuid,
      item.id,
      reviewerNameInput.trim() || requesterLabel,
    );
    if (updated) {
      setDeliverables(prev =>
        prev.map(d =>
          d.id === item.id
            ? { ...d, status: 'Done', revision_notes: null, revision_source: null }
            : d,
        ),
      );
      await refreshDeliverableHistory(item.id);
      toast.success('Deliverable approved!');
    } else {
      toast.error('Failed to approve deliverable. Please try again.');
    }
    setIsSubmitting(false);
  };

  const handleRequestRevision = async () => {
    if ((!selectedVideo && !selectedDeliverable) || !revisionNote.trim()) return;
    setIsSubmitting(true);
    const cleanNote = revisionNote.trim();
    const author = reviewerNameInput.trim() || requesterLabel || 'Reviewer';

    if (selectedDeliverable) {
      const updated = await externalRequestDeliverableRevision(
        submissionUuid,
        selectedDeliverable.id,
        cleanNote,
        author,
      );
      if (updated) {
        setDeliverables(prev =>
          prev.map(d =>
            d.id === selectedDeliverable.id
              ? {
                  ...d,
                  status: 'In Progress',
                  revision_notes: cleanNote,
                  revision_source: 'lecturer',
                  revision_author_name: author,
                }
              : d,
          ),
        );
        await refreshDeliverableHistory(selectedDeliverable.id);
        setIsDialogOpen(false);
        setRevisionNote('');
        setSelectedDeliverable(null);
        toast.success('Revision request sent to the production team.');
      } else {
        toast.error('Failed to submit revision request.');
      }
      setIsSubmitting(false);
      return;
    }

    if (selectedVideo) {
      const updated = await externalRequestRevision(
        submissionUuid,
        selectedVideo.id,
        cleanNote,
        author,
      );
      if (updated) {
        setVideos(prev =>
          prev.map(v =>
            v.id === selectedVideo.id
              ? {
                  ...v,
                  status: 'Video Editing',
                  revision_notes: cleanNote,
                  revision_source: 'lecturer',
                  revision_author_name: author,
                }
              : v,
          ),
        );
        await refreshHistory(selectedVideo.id);
        setIsDialogOpen(false);
        setRevisionNote('');
        setSelectedVideo(null);
        toast.success('Revision request sent to the production team.');
      } else {
        toast.error('Failed to submit revision request.');
      }
    }
    setIsSubmitting(false);
  };

  return (
    <div className="min-h-screen bg-[#f6f8fb]">
      {/* Branded Top Bar */}
      <header className="border-b border-slate-200/80 bg-[#0b1220] text-white">
        <div className="mx-auto flex max-w-4xl items-center justify-between px-4 py-4 sm:px-6">
          <div className="flex items-center gap-2.5">
            <span
              aria-hidden
              className="flex h-8 w-8 items-center justify-center rounded-lg bg-[var(--brand)]"
            >
              <svg width="16" height="16" viewBox="0 0 20 20" fill="none">
                <rect
                  x="2.25"
                  y="3.5"
                  width="15.5"
                  height="13"
                  rx="3"
                  stroke="white"
                  strokeWidth="1.75"
                />
                <path d="M8.5 7.4L13.1 10L8.5 12.6V7.4Z" fill="white" />
              </svg>
            </span>
            <div className="leading-tight">
              <span className="font-display block text-[15px] font-bold tracking-[-0.02em] text-white">
                {hasVideos ? 'DCS Video Review Portal' : 'DCS Project Review Portal'}
              </span>
              <span className="block text-[11px] text-slate-400">
                Center for Teaching &amp; Learning · UPH
              </span>
            </div>
          </div>

          {totalItems > 0 ? (
            <span className="rounded-full border border-white/15 bg-white/10 px-3 py-1 text-xs font-semibold tabular-nums text-slate-100">
              {doneItems} / {totalItems} approved
            </span>
          ) : (
            <span className="rounded-full border border-white/15 bg-white/10 px-3 py-1 text-xs font-semibold text-slate-100">
              Feedback Survey
            </span>
          )}
        </div>
      </header>

      <div className="mx-auto max-w-4xl space-y-6 px-4 py-8 sm:px-6">
        {/* Project Header Card */}
        <section className="rounded-2xl border border-slate-200/90 bg-white p-6 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="space-y-1">
              <h1 className="font-display text-[24px] font-bold leading-tight tracking-[-0.025em] text-slate-900">
                {project.course_name}
              </h1>
              <p className="text-[13.5px] text-slate-600">
                {requesterLabel ? (
                  <>
                    <span className="text-slate-400">
                      {isCourseProject && lecturerName ? 'Lecturer: ' : 'Requested by: '}
                    </span>
                    <span className="font-medium text-slate-800">{requesterLabel}</span>
                  </>
                ) : (
                  'UPH Production Review'
                )}
              </p>
            </div>

            {inReviewCount > 0 ? (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-200 bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-800">
                <Clock className="h-3.5 w-3.5" />
                {inReviewCount}{' '}
                {inReviewCount === 1
                  ? hasVideos && !hasDeliverables
                    ? 'video'
                    : !hasVideos && hasDeliverables
                      ? 'deliverable'
                      : 'item'
                  : itemLabelPlural}{' '}
                ready for your review
              </span>
            ) : allApproved && totalItems > 0 ? (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-800">
                <CheckCircle2 className="h-3.5 w-3.5" />
                All {itemLabelPlural} approved
              </span>
            ) : null}
          </div>

          {allApproved && !submittedAtState && totalItems > 0 ? (
            <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-200/90 bg-emerald-50/75 px-4 py-3.5 text-[13.5px] text-emerald-950">
              <div className="flex items-start gap-2.5">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                <div>
                  <span className="font-semibold">
                    All {totalItems} {itemLabelPlural} have been approved.
                  </span>{' '}
                  <span className="text-emerald-900/85">
                    Please share your final feedback on our production service.
                  </span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  document
                    .getElementById('final-satisfaction-survey')
                    ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                }}
                className="inline-flex h-9 shrink-0 cursor-pointer items-center gap-1.5 rounded-lg bg-[var(--brand)] px-4 text-xs font-semibold text-white shadow-xs transition-colors duration-150 hover:bg-[var(--brand-hover)]"
              >
                Give feedback
                <ArrowDown className="h-3.5 w-3.5" />
              </button>
            </div>
          ) : allApproved && submittedAtState ? (
            <div className="mt-5 flex items-center gap-2.5 rounded-xl border border-emerald-200/80 bg-emerald-50/60 px-4 py-3 text-[13px] text-emerald-900">
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
              <span>
                {totalItems > 0 ? `All ${itemLabelPlural} are approved and your ` : 'Your '}
                final satisfaction survey was submitted on{' '}
                <strong>{format(new Date(submittedAtState), 'd MMMM yyyy')}</strong>.
              </span>
            </div>
          ) : totalItems > 0 ? (
            <div className="mt-5 flex items-start gap-3 rounded-xl border border-blue-200/80 bg-blue-50/70 px-4 py-3 text-[13px] leading-relaxed text-blue-950">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-blue-600" />
              <div>
                {hasVideos && !hasDeliverables ? (
                  <>
                    Watch each video using <strong>Open video</strong>, then click{' '}
                    <strong>Approve</strong> if it’s ready or <strong>Request revision</strong> to
                    send changes to our editor. Your previous revision requests stay saved right on
                    each video card so you can easily verify every update.
                  </>
                ) : (
                  <>
                    Review each item using <strong>Open asset</strong> / <strong>Open video</strong>
                    , then click <strong>Approve</strong> if it’s ready or{' '}
                    <strong>Request revision</strong> to send changes back to our team.
                  </>
                )}
              </div>
            </div>
          ) : null}
        </section>

        {/* Deliverables Review List (Graphic Design, Workshop, Event, Social Media, etc.) */}
        {visibleDeliverables.length > 0 && (
          <div className="space-y-4">
            {hasVideos && (
              <h2 className="flex items-center gap-2 text-sm font-semibold uppercase tracking-wide text-slate-500">
                <Layers className="h-4 w-4 text-violet-500" />
                Deliverables ({doneDeliverables}/{deliverables.length} approved)
              </h2>
            )}
            {visibleDeliverables.map((item, idx) => {
              const logs = deliverableHistoryLogs[item.id] ?? [];
              const externalRevisions = logs.filter(l => l.status_context === 'Revision Requested');
              const showRevisionNote =
                item.status === 'In Progress' && Boolean(item.revision_notes?.trim());
              const statusPill =
                item.status === 'Done'
                  ? { label: 'Approved', cls: 'border-emerald-200 bg-emerald-50 text-emerald-800' }
                  : item.status === 'Review'
                    ? {
                        label:
                          externalRevisions.length > 0
                            ? `Updated · Ready for review`
                            : 'Ready for your review',
                        cls: 'border-amber-200 bg-amber-50 text-amber-800',
                      }
                    : {
                        label: 'In revision with team',
                        cls: 'border-blue-200 bg-blue-50 text-blue-800',
                      };

              return (
                <article
                  key={`deliv-${item.id}`}
                  className={cn(
                    'overflow-hidden rounded-2xl border bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04)] transition-all',
                    item.status === 'Review'
                      ? 'border-amber-300/90 ring-1 ring-amber-100'
                      : 'border-slate-200/90',
                  )}
                >
                  <div className="p-5 sm:p-6">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-xs font-semibold text-slate-400">
                            {String(idx + 1).padStart(2, '0')}
                          </span>
                          <h3 className="text-[16px] font-semibold text-slate-900">{item.title}</h3>
                          <span className="rounded-full border border-violet-200 bg-violet-50 px-2.5 py-0.5 text-[11px] font-semibold text-violet-700">
                            {item.deliverable_type}
                          </span>
                          <span
                            className={cn(
                              'rounded-full border px-2.5 py-0.5 text-[11px] font-semibold',
                              statusPill.cls,
                            )}
                          >
                            {statusPill.label}
                          </span>
                        </div>
                        {item.notes && (
                          <p className="mt-1.5 text-xs text-slate-500">{item.notes}</p>
                        )}
                      </div>

                      {item.asset_url && (
                        <a
                          href={item.asset_url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 text-xs font-semibold text-slate-800 shadow-2xs transition-colors hover:border-[var(--brand-border)] hover:bg-[var(--brand-soft)] hover:text-[color:var(--brand-ink)]"
                        >
                          <ExternalLink className="h-3.5 w-3.5" />
                          Open asset
                        </a>
                      )}
                    </div>

                    {showRevisionNote && (
                      <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50/75 px-4 py-3 text-xs text-amber-950">
                        <p className="font-semibold">Your revision request:</p>
                        <p className="mt-1 whitespace-pre-wrap text-amber-900">
                          {item.revision_notes}
                        </p>
                      </div>
                    )}

                    <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4">
                      <button
                        type="button"
                        onClick={() => toggleDeliverableHistory(item.id)}
                        className="inline-flex cursor-pointer items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-slate-900"
                      >
                        <HistoryIcon className="h-3.5 w-3.5" />
                        {expandedDelivHistory[item.id] ? 'Hide history' : 'Review history'}
                        {logs.length > 0 && (
                          <span className="rounded-full bg-slate-100 px-1.5 py-0.25 text-[10px] font-semibold tabular-nums text-slate-600">
                            {logs.length}
                          </span>
                        )}
                      </button>

                      {item.status === 'Review' ? (
                        <div className="flex flex-wrap items-center gap-2">
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            disabled={isSubmitting}
                            onClick={() => {
                              setSelectedVideo(null);
                              setSelectedDeliverable(item);
                              setRevisionNote('');
                              setIsDialogOpen(true);
                            }}
                            className="h-9 cursor-pointer border-amber-300 bg-amber-50/60 text-amber-900 hover:bg-amber-100/80"
                          >
                            <MessageSquare className="mr-1.5 h-3.5 w-3.5" />
                            Request revision
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            disabled={isSubmitting}
                            onClick={() => handleApproveDeliverable(item)}
                            className="h-9 cursor-pointer bg-emerald-600 text-white hover:bg-emerald-700"
                          >
                            <CheckCircle2 className="mr-1.5 h-3.5 w-3.5" />
                            Approve
                          </Button>
                        </div>
                      ) : item.status === 'Done' ? (
                        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700">
                          <CheckCircle2 className="h-4 w-4" />
                          Approved
                        </span>
                      ) : (
                        <span className="text-xs font-medium text-blue-700">
                          Team is working on your revision…
                        </span>
                      )}
                    </div>
                  </div>

                  {expandedDelivHistory[item.id] && (
                    <div className="border-t border-slate-100 bg-slate-50/75 px-5 py-4 sm:px-6">
                      {loadingDelivHistory[item.id] ? (
                        <div className="flex items-center gap-2 text-xs text-slate-500">
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          Loading history…
                        </div>
                      ) : logs.length === 0 ? (
                        <p className="text-xs text-slate-500">No review notes recorded yet.</p>
                      ) : (
                        <div className="space-y-3 border-l-2 border-slate-200 pl-4">
                          {logs.map(log => (
                            <div key={log.id} className="text-xs">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="font-semibold text-slate-800">
                                  {log.status_context || 'Update'}
                                </span>
                                <span className="text-[11px] text-slate-400">
                                  {format(new Date(log.created_at), 'd MMM yyyy, HH:mm')}
                                </span>
                              </div>
                              <p className="mt-0.5 whitespace-pre-wrap text-slate-700">
                                {log.feedback_text}
                              </p>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        )}

        {/* Video List */}
        {visibleVideos.length === 0 && visibleDeliverables.length === 0 && totalItems > 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center text-sm text-slate-500">
            Items for this project are still in production and will appear here as soon as they are
            ready for your review.
          </div>
        ) : visibleVideos.length > 0 ? (
          <div className="space-y-4">
            {hasDeliverables && (
              <h2 className="flex items-center gap-2 text-sm font-semibold uppercase tracking-wide text-slate-500">
                <PlayCircle className="h-4 w-4 text-slate-400" />
                Videos ({doneVideos}/{videos.length} approved)
              </h2>
            )}
            {visibleVideos.map((video, idx) => {
              const logs = historyLogs[video.id] ?? [];
              const externalRevisions = logs.filter(l => l.status_context === 'Revision Requested');
              const latestEditorUpdate = logs.find(
                l => l.status_context === 'Ready for Review' || l.author_type === 'editor',
              );
              const latestExternalRevision = externalRevisions[0] ?? null;
              const roundNumber = externalRevisions.length + 1;
              const isInternalEdit =
                video.status === 'Video Editing' &&
                (video.revision_source === 'id' || video.revision_source === 'admin');
              const showPublicRevisionNote =
                video.status === 'Video Editing' &&
                !isInternalEdit &&
                Boolean(video.revision_notes);

              const statusPill =
                video.status === 'Done'
                  ? { label: 'Approved', cls: 'border-emerald-200 bg-emerald-50 text-emerald-800' }
                  : video.status === 'Review'
                    ? { label: 'Ready for your review', cls: 'border-amber-200 bg-amber-50 text-amber-900' }
                    : { label: 'In editing', cls: 'border-blue-200 bg-blue-50 text-blue-800' };

              return (
                <article
                  key={video.id}
                  className={cn(
                    'overflow-hidden rounded-2xl border bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04)]',
                    video.status === 'Review'
                      ? 'border-amber-200/90'
                      : video.status === 'Done'
                        ? 'border-emerald-200/70'
                        : 'border-slate-200/90',
                  )}
                >
                  <div className="p-5 sm:p-6">
                    <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                      <div className="min-w-0 flex-1 space-y-2.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-xs font-semibold tabular-nums text-slate-400">
                            {String(idx + 1).padStart(2, '0')}
                          </span>
                          <h2 className="font-display text-[17px] font-bold leading-snug text-slate-900">
                            {video.title}
                          </h2>
                          <span
                            className={cn(
                              'rounded-full border px-2.5 py-0.5 text-[11.5px] font-semibold',
                              statusPill.cls,
                            )}
                          >
                            {statusPill.label}
                          </span>
                          {roundNumber > 1 && video.status !== 'Done' && (
                            <span className="rounded-full border border-slate-200 bg-slate-100 px-2 py-0.5 text-[11px] font-semibold tabular-nums text-slate-600">
                              Round {roundNumber}
                            </span>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center gap-3">
                          {video.video_link ? (
                            <a
                              href={
                                video.video_link.startsWith('http')
                                  ? video.video_link
                                  : `https://${video.video_link}`
                              }
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-1.5 text-[13px] font-semibold text-slate-800 transition-colors hover:border-[var(--brand-border)] hover:bg-[var(--brand-soft)] hover:text-[color:var(--brand-ink)]"
                            >
                              <PlayCircle className="h-4 w-4 text-[color:var(--brand)]" />
                              Open video
                              <ExternalLink className="h-3.5 w-3.5 opacity-60" />
                            </a>
                          ) : (
                            <span className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-medium text-rose-700">
                              <AlertCircle className="h-3.5 w-3.5" />
                              Video link not attached yet
                            </span>
                          )}

                          {(video.duration_minutes || video.duration_seconds) ? (
                            <span className="text-xs font-medium tabular-nums text-slate-500">
                              Duration: {video.duration_minutes ?? 0}m {video.duration_seconds ?? 0}s
                            </span>
                          ) : null}
                        </div>
                      </div>

                      {/* Review Actions */}
                      <div className="flex shrink-0 flex-wrap items-center gap-2 sm:justify-end">
                        {video.status === 'Done' ? (
                          <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-4 py-2 text-[13px] font-semibold text-emerald-800">
                            <CheckCircle2 className="h-4 w-4" />
                            Approved
                          </span>
                        ) : video.status === 'Review' ? (
                          <>
                            <Button
                              type="button"
                              variant="outline"
                              disabled={isSubmitting}
                              onClick={() => {
                                setSelectedVideo(video);
                                setRevisionNote('');
                                setIsDialogOpen(true);
                              }}
                              className="cursor-pointer border-amber-300 bg-white text-amber-900 hover:bg-amber-50"
                            >
                              <MessageSquare className="mr-1.5 h-4 w-4" />
                              Request revision
                            </Button>
                            <Button
                              type="button"
                              disabled={isSubmitting}
                              onClick={() => handleApprove(video)}
                              className="cursor-pointer bg-emerald-600 text-white hover:bg-emerald-700"
                            >
                              <CheckCircle2 className="mr-1.5 h-4 w-4" />
                              Approve
                            </Button>
                          </>
                        ) : (
                          <span className="inline-flex items-center gap-1.5 rounded-lg border border-blue-200/80 bg-blue-50/70 px-3 py-1.5 text-xs font-medium text-blue-800">
                            <Clock className="h-3.5 w-3.5" />
                            Editor updating video…
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Context Callouts: never leak internal ID feedback */}
                    {isInternalEdit && (
                      <div className="mt-4 rounded-xl border border-blue-200/80 bg-blue-50/50 px-4 py-3 text-[13px] text-blue-950">
                        Our production team is currently polishing this video. We’ll notify you as
                        soon as the updated version is ready for your review.
                      </div>
                    )}

                    {showPublicRevisionNote && (
                      <div className="mt-4 rounded-xl border border-amber-200/80 bg-amber-50/60 px-4 py-3 text-[13px] text-amber-950">
                        <p className="text-xs font-semibold text-amber-900">
                          Your active revision request (editor is working on this):
                        </p>
                        <p className="mt-1 whitespace-pre-wrap break-words leading-relaxed">
                          {video.revision_notes}
                        </p>
                      </div>
                    )}

                    {/* When back in Review on Round 2+, show BOTH editor's update note AND previous request */}
                    {video.status === 'Review' && (latestEditorUpdate || latestExternalRevision) && (
                      <div className="mt-4 grid gap-3 sm:grid-cols-2">
                        {latestExternalRevision && (
                          <div className="rounded-xl border border-slate-200/90 bg-slate-50/80 px-3.5 py-2.5 text-[12.5px]">
                            <p className="font-semibold text-slate-700">
                              Your previous request ({format(new Date(latestExternalRevision.created_at), 'd MMM')}):
                            </p>
                            <p className="mt-1 whitespace-pre-wrap break-words text-slate-600">
                              {latestExternalRevision.feedback_text}
                            </p>
                          </div>
                        )}
                        {latestEditorUpdate && (
                          <div className="rounded-xl border border-blue-200/80 bg-blue-50/50 px-3.5 py-2.5 text-[12.5px]">
                            <p className="flex items-center gap-1.5 font-semibold text-blue-900">
                              <Send className="h-3 w-3 text-blue-600" />
                              Latest editor update ({format(new Date(latestEditorUpdate.created_at), 'd MMM')}):
                            </p>
                            <p className="mt-1 whitespace-pre-wrap break-words text-blue-950">
                              {latestEditorUpdate.feedback_text}
                            </p>
                          </div>
                        )}
                      </div>
                    )}

                    {/* Full Revision History Toggle */}
                    {logs.length > 0 && (
                      <div className="mt-3.5 border-t border-slate-100 pt-3">
                        <button
                          type="button"
                          onClick={() => toggleHistory(video.id)}
                          className="inline-flex cursor-pointer items-center gap-1.5 text-xs font-medium text-slate-500 transition-colors hover:text-[color:var(--brand)]"
                        >
                          <HistoryIcon className="h-3.5 w-3.5" />
                          {expandedHistory[video.id]
                            ? 'Hide full revision history'
                            : `View full revision history (${logs.length})`}
                        </button>
                      </div>
                    )}
                  </div>

                  {/* Expanded Timeline */}
                  {expandedHistory[video.id] && (
                    <div className="border-t border-slate-200/80 bg-slate-50/70 px-5 py-4 sm:px-6">
                      {loadingHistory[video.id] ? (
                        <div className="flex items-center gap-2 py-2 text-xs text-slate-500">
                          <Loader2 className="h-4 w-4 animate-spin text-[color:var(--brand)]" />
                          Loading history…
                        </div>
                      ) : logs.length === 0 ? (
                        <p className="text-xs italic text-slate-500">No revision history yet.</p>
                      ) : (
                        <div className="relative space-y-3.5 pl-5 before:absolute before:bottom-1 before:left-[6px] before:top-1.5 before:w-px before:bg-slate-200">
                          {logs.map(log => {
                            const isApproved = log.status_context === 'Approved';
                            const isReady = log.status_context === 'Ready for Review';
                            const pill = isApproved
                              ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                              : isReady
                                ? 'border-blue-200 bg-blue-50 text-blue-800'
                                : 'border-amber-200 bg-amber-50 text-amber-900';
                            const dot = isApproved
                              ? 'border-emerald-500 bg-emerald-100'
                              : isReady
                                ? 'border-blue-500 bg-blue-100'
                                : 'border-amber-500 bg-amber-100';
                            const label = isApproved
                              ? 'Approved'
                              : isReady
                                ? `Editor update${log.author_name ? ` · ${log.author_name}` : ''}`
                                : `Revision requested${log.author_name ? ` · ${log.author_name}` : ''}`;

                            return (
                              <div key={log.id} className="relative">
                                <span
                                  className={cn(
                                    'absolute -left-5 top-1 h-3 w-3 rounded-full border-2',
                                    dot,
                                  )}
                                />
                                <div className="mb-1 flex flex-wrap items-center gap-2 text-xs">
                                  <span
                                    className={cn(
                                      'rounded-full border px-2 py-0.5 text-[11px] font-semibold',
                                      pill,
                                    )}
                                  >
                                    {label}
                                  </span>
                                  <span className="text-[11px] text-slate-400">
                                    {format(new Date(log.created_at), 'd MMM yyyy, HH:mm')}
                                  </span>
                                </div>
                                <p className="whitespace-pre-wrap break-words text-[13px] leading-relaxed text-slate-700">
                                  {log.feedback_text}
                                </p>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        ) : null}

        {/* Request Revision Modal */}
        <Dialog
          open={isDialogOpen}
          onOpenChange={open => {
            setIsDialogOpen(open);
            if (!open) {
              setSelectedVideo(null);
              setSelectedDeliverable(null);
            }
          }}
        >
          <DialogContent className="max-w-lg">
            <DialogHeader>
              <DialogTitle>Request revision</DialogTitle>
              <DialogDescription>
                {selectedDeliverable?.title ?? selectedVideo?.title}
              </DialogDescription>
            </DialogHeader>

            <div className="space-y-4 py-1">
              {selectedVideo &&
                (historyLogs[selectedVideo.id] ?? []).filter(
                  l => l.status_context === 'Revision Requested',
                ).length > 0 && (
                  <div className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs text-slate-600">
                    <p className="font-semibold text-slate-700">
                      Your previous request (saved automatically in history):
                    </p>
                    <p className="mt-1 line-clamp-3 whitespace-pre-wrap">
                      {
                        (historyLogs[selectedVideo.id] ?? []).find(
                          l => l.status_context === 'Revision Requested',
                        )?.feedback_text
                      }
                    </p>
                  </div>
                )}

              {!lecturerName && (
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Your name <span className="font-normal text-slate-400">(optional)</span>
                  </label>
                  <input
                    type="text"
                    value={reviewerNameInput}
                    onChange={e => setReviewerNameInput(e.target.value)}
                    placeholder={requesterLabel || 'e.g. Registrar Office — Name'}
                    className="h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-900 focus:border-[var(--brand)] focus:outline-none"
                  />
                </div>
              )}

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  What needs to be changed?
                </label>
                <Textarea
                  placeholder={
                    selectedDeliverable
                      ? 'e.g. Change headline font size; update event date on page 2…'
                      : 'e.g. 00:45 — increase voice volume slightly; 02:10 — fix typo on slide title…'
                  }
                  value={revisionNote}
                  onChange={e => setRevisionNote(e.target.value)}
                  rows={4}
                />
              </div>
            </div>

            <DialogFooter>
              <Button variant="ghost" onClick={() => setIsDialogOpen(false)} disabled={isSubmitting}>
                Cancel
              </Button>
              <Button
                onClick={handleRequestRevision}
                disabled={isSubmitting || !revisionNote.trim()}
                className="bg-amber-600 text-white hover:bg-amber-700"
              >
                {isSubmitting ? 'Sending…' : 'Send revision request'}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        {/* Final Satisfaction Survey (unlocks once all videos are Approved) */}
        {allApproved && (
          <section id="final-satisfaction-survey" className="scroll-mt-6 pt-4">
            {submittedAtState ? (
              <div className="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-6 text-center">
                <CheckCircle2 className="mx-auto h-9 w-9 text-emerald-600" />
                <h2 className="font-display mt-3 text-lg font-bold text-emerald-950">
                  Thank you for your feedback!
                </h2>
                <p className="mt-1 text-sm text-emerald-800">
                  Your post-project satisfaction survey was submitted on{' '}
                  {format(new Date(submittedAtState), 'd MMMM yyyy')}.
                </p>
              </div>
            ) : (
              <FeedbackSurveyForm
                project={project}
                submissionUuid={submissionUuid}
                hasVideos={hasVideos}
                hasDeliverables={hasDeliverables}
                onSubmitted={setSubmittedAtState}
              />
            )}
          </section>
        )}
      </div>
    </div>
  );
}
