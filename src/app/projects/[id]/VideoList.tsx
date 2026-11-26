'use client';

import { useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowDown,
  ArrowUp,
  Calendar,
  CheckCircle,
  Clock,
  ExternalLink,
  Film,
  History as HistoryIcon,
  Pencil,
  Plus,
  Send,
  Trash2,
  User,
} from 'lucide-react';
import {
  addVideoToProject,
  deleteVideo,
  moveVideo,
  markVideoReadyForReview,
} from './actions';
import SubmitButton from '@/components/SubmitButton';
import { MAIN_EDITOR_ROLE } from '@/lib/constants';
import { type Video, type Profile, type Assignment } from '@/lib/types';
import VideoEditForm from './VideoEditForm';
import VideoHistoryModal from './VideoHistoryModal';
import ConfirmationModal from '@/components/ConfirmationModal';
import { StatusBadge } from '@/components/insight/StatusBadge';
import {
  daysUntil,
  deadlineFor,
  deadlineLabel,
  formatDateShort,
  hasOwnDeadline,
} from '@/lib/dates';
import { cn } from '@/lib/utils';
import {
  BRAND_BUTTON_CLASS,
  FIELD_INPUT_CLASS,
  FormSectionCard,
} from '@/components/projects/FormPrimitives';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from '@/components/ui/dialog';
import { Textarea } from '@/components/ui/textarea';
import { Button } from '@/components/ui/button';

type VideoListProps = {
  videos: Video[];
  projectId: number;
  projectDueDate?: string | null;
  profiles: Profile[];
  assignments: Assignment[];
};

export default function VideoList({
  videos,
  projectId,
  projectDueDate,
  profiles,
  assignments,
}: VideoListProps) {
  const [editingId, setEditingId] = useState<number | null>(null);
  const [isEditingDirty, setIsEditingDirty] = useState(false);
  const [historyVideo, setHistoryVideo] = useState<{ id: number; title: string } | null>(null);

  const [confirmModal, setConfirmModal] = useState<{
    isOpen: boolean;
    title: string;
    description: string;
    onConfirm: () => void;
    variant?: 'danger' | 'warning';
    confirmText?: string;
  }>({
    isOpen: false,
    title: '',
    description: '',
    onConfirm: () => {},
  });

  const [isReadyDialogOpen, setIsReadyDialogOpen] = useState(false);
  const [selectedVideoForReady, setSelectedVideoForReady] = useState<Video | null>(null);
  const [completionNotes, setCompletionNotes] = useState('');
  const [isActionSubmitting, setIsActionSubmitting] = useState(false);
  const [expandedNotes, setExpandedNotes] = useState<Record<number, boolean>>({});

  const handleMarkReadySubmit = async () => {
    if (!selectedVideoForReady) return;
    setIsActionSubmitting(true);
    const formData = new FormData();
    formData.append('videoId', String(selectedVideoForReady.id));
    formData.append('projectId', String(projectId));
    formData.append('completionNotes', completionNotes);

    const result = await markVideoReadyForReview(formData);
    setIsActionSubmitting(false);
    if (result && 'error' in result) {
      alert(result.error);
    } else {
      setIsReadyDialogOpen(false);
      setCompletionNotes('');
      setSelectedVideoForReady(null);
    }
  };

  const addVideoWithId = addVideoToProject.bind(null, projectId);
  const formRef = useRef<HTMLFormElement>(null);

  const handleEditClick = (videoId: number) => {
    if (editingId === videoId) return;

    if (isEditingDirty) {
      setConfirmModal({
        isOpen: true,
        title: 'Unsaved Changes',
        description: 'You have unsaved changes. Discard?',
        variant: 'warning',
        confirmText: 'Discard',
        onConfirm: () => {
          setEditingId(videoId);
          setIsEditingDirty(false);
        },
      });
    } else {
      setEditingId(videoId);
    }
  };

  const projectMainEditor = assignments.find(a => a.role === MAIN_EDITOR_ROLE);
  const projectMainEditorId = projectMainEditor?.profiles?.id || null;
  const profileNameById = new Map(profiles.map(p => [p.id, p.full_name]));

  const sortedVideos = [...videos].sort((a, b) => {
    if (
      a.position !== null &&
      a.position !== undefined &&
      b.position !== null &&
      b.position !== undefined
    ) {
      return a.position - b.position;
    }
    return a.id - b.id;
  });

  const doneCount = sortedVideos.filter(v => v.status === 'Done').length;

  return (
    <>
      <FormSectionCard
        icon={<Film className="h-4.5 w-4.5" />}
        title="Videos"
        description="Track production stages, deadlines, editor credit, and lecturer reviews per video."
        accent="emerald"
        badge={`${doneCount}/${sortedVideos.length} Done`}
      >
        {/* Quick Add Video bar */}
        <form
          action={async formData => {
            await addVideoWithId(formData);
            formRef.current?.reset();
          }}
          ref={formRef}
          className="mb-5 flex flex-col gap-3 rounded-xl border border-slate-200/90 bg-slate-50/80 p-3.5 sm:flex-row sm:items-center"
        >
          <input
            type="text"
            name="title"
            placeholder="Add a new video title…"
            className={cn(FIELD_INPUT_CLASS, 'flex-1 bg-white py-2')}
            required
          />
          <SubmitButton
            className={cn(BRAND_BUTTON_CLASS, 'shrink-0 px-4 py-2 text-sm')}
            pendingText="Adding…"
          >
            <Plus className="h-4 w-4" />
            Add Video
          </SubmitButton>
        </form>

        {/* Video rows */}
        <div className="space-y-3">
          {sortedVideos.length > 0 ? (
            sortedVideos.map((video, index) => {
              const editorName = video.main_editor_id
                ? profileNameById.get(video.main_editor_id) ?? 'Unknown'
                : null;
              const deadline = deadlineFor(video, { due_date: projectDueDate });
              const ownDeadline = hasOwnDeadline(video);
              const remaining = video.status === 'Done' ? null : daysUntil(deadline);
              const isOverdue = remaining != null && remaining < 0;
              const hasDuration = Boolean(video.duration_minutes || video.duration_seconds);

              return (
                <div
                  key={video.id}
                  className={cn(
                    'flex gap-3.5 rounded-xl border p-4 transition-all',
                    editingId === video.id
                      ? 'border-[var(--brand-border)] bg-white shadow-sm'
                      : 'border-slate-200/90 bg-white hover:border-slate-300 hover:shadow-2xs',
                  )}
                >
                  {/* Order Controls */}
                  <div className="flex shrink-0 flex-col items-center justify-center gap-1 border-r border-slate-200/80 pr-3">
                    <span className="mb-0.5 font-mono text-[11px] font-semibold text-slate-400">
                      {String(index + 1).padStart(2, '0')}
                    </span>
                    <form action={moveVideo}>
                      <input type="hidden" name="videoId" value={video.id} />
                      <input type="hidden" name="projectId" value={projectId} />
                      <input type="hidden" name="direction" value="up" />
                      <SubmitButton
                        className="rounded-md p-1 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700 disabled:opacity-25"
                        pendingText="↑"
                        disabled={index === 0}
                      >
                        <ArrowUp className="h-4 w-4" />
                      </SubmitButton>
                    </form>
                    <form action={moveVideo}>
                      <input type="hidden" name="videoId" value={video.id} />
                      <input type="hidden" name="projectId" value={projectId} />
                      <input type="hidden" name="direction" value="down" />
                      <SubmitButton
                        className="rounded-md p-1 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700 disabled:opacity-25"
                        pendingText="↓"
                        disabled={index === sortedVideos.length - 1}
                      >
                        <ArrowDown className="h-4 w-4" />
                      </SubmitButton>
                    </form>
                  </div>

                  <div className="min-w-0 flex-1">
                    {editingId === video.id ? (
                      <VideoEditForm
                        video={video}
                        projectId={projectId}
                        profiles={profiles}
                        projectMainEditorId={projectMainEditorId}
                        onCancel={() => {
                          setEditingId(null);
                          setIsEditingDirty(false);
                        }}
                        onDirtyChange={setIsEditingDirty}
                      />
                    ) : (
                      <div className="flex flex-col gap-3.5 sm:flex-row sm:items-start sm:justify-between">
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <p className="text-[15px] font-semibold text-slate-900 [overflow-wrap:anywhere]">
                              {video.title}
                            </p>
                            {video.video_link && (
                              <a
                                href={video.video_link}
                                target="_blank"
                                rel="noopener noreferrer"
                                title="Open video link"
                                className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-xs font-medium text-[color:var(--brand)] transition-colors hover:bg-[var(--brand-soft)]"
                              >
                                <ExternalLink className="h-3.5 w-3.5" />
                              </a>
                            )}
                          </div>

                          {/* Primary metadata strip: Editor, Deadline, Delivered, Duration, Size, History */}
                          <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600">
                            <span className="inline-flex items-center gap-1">
                              <User className="h-3.5 w-3.5 text-slate-400" />
                              {editorName ?? (
                                <span className="italic text-slate-400">from project</span>
                              )}
                            </span>

                            {deadline && (
                              <span
                                className={cn(
                                  'inline-flex items-center gap-1',
                                  isOverdue && 'font-semibold text-red-600',
                                )}
                                title={
                                  ownDeadline
                                    ? 'Per-video deadline'
                                    : 'Inherited from project deadline'
                                }
                              >
                                <Calendar className="h-3.5 w-3.5 text-slate-400" />
                                Due {formatDateShort(deadline)}
                                {!ownDeadline && (
                                  <span className="text-slate-400">(project)</span>
                                )}
                                {remaining != null && (
                                  <span
                                    className={cn(
                                      isOverdue
                                        ? 'text-red-600'
                                        : remaining <= 7
                                          ? 'font-medium text-amber-700'
                                          : 'text-slate-400',
                                    )}
                                  >
                                    · {deadlineLabel(remaining)}
                                  </span>
                                )}
                              </span>
                            )}

                            {video.delivered_at && (
                              <span className="inline-flex items-center gap-1 text-slate-600">
                                <Send className="h-3 w-3 text-slate-400" />
                                Delivered {formatDateShort(video.delivered_at)}
                              </span>
                            )}

                            <span className="inline-flex items-center gap-1 tabular-nums text-slate-500">
                              <Clock className="h-3.5 w-3.5 text-slate-400" />
                              {hasDuration
                                ? `${video.duration_minutes || 0}m ${video.duration_seconds || 0}s`
                                : 'No duration'}
                            </span>

                            {video.video_size_mb ? (
                              <span className="tabular-nums text-slate-500">
                                {video.video_size_mb} MB
                              </span>
                            ) : null}

                            <button
                              type="button"
                              onClick={() =>
                                setHistoryVideo({ id: video.id, title: video.title })
                              }
                              className="inline-flex items-center gap-1 font-medium text-slate-500 transition-colors hover:text-[color:var(--brand)]"
                              title="View Revision History"
                            >
                              <HistoryIcon className="h-3.5 w-3.5" />
                              History
                            </button>
                          </div>

                          {video.revision_notes &&
                            video.status !== 'Done' &&
                            (() => {
                              const isLong = video.revision_notes.length > 200;
                              const isExpanded = expandedNotes[video.id];
                              const text =
                                isLong && !isExpanded
                                  ? video.revision_notes.slice(0, 200) + '…'
                                  : video.revision_notes;
                              return (
                                <div className="mt-2.5 flex max-w-xl items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800">
                                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                                  <div className="min-w-0 flex-1">
                                    <span className="mb-0.5 block text-xs font-semibold uppercase tracking-wide text-amber-900">
                                      Lecturer Feedback
                                    </span>
                                    <div className="whitespace-pre-wrap break-words text-sm">
                                      {text}
                                    </div>
                                    {isLong && (
                                      <button
                                        type="button"
                                        onClick={() =>
                                          setExpandedNotes(prev => ({
                                            ...prev,
                                            [video.id]: !prev[video.id],
                                          }))
                                        }
                                        className="mt-1.5 text-xs font-semibold text-amber-900 underline decoration-dotted hover:text-amber-950"
                                      >
                                        {isExpanded ? 'Show Less' : 'Show More'}
                                      </button>
                                    )}
                                  </div>
                                </div>
                              );
                            })()}

                          {video.status === 'Done' && (
                            <div className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-emerald-700">
                              <CheckCircle className="h-3.5 w-3.5" />
                              Lecturer Approved
                            </div>
                          )}

                          {video.notes && (
                            <div
                              className="mt-1.5 max-w-xl truncate text-xs text-slate-500"
                              title={video.notes}
                            >
                              <span className="font-semibold text-slate-700">Notes:</span>{' '}
                              {video.notes}
                            </div>
                          )}
                        </div>

                        {/* Right actions */}
                        <div className="flex shrink-0 flex-wrap items-center gap-2 sm:justify-end">
                          <StatusBadge status={video.status} />

                          {video.status === 'Video Editing' &&
                            (video.video_link ? (
                              <button
                                type="button"
                                onClick={() => {
                                  setSelectedVideoForReady(video);
                                  setCompletionNotes('');
                                  setIsReadyDialogOpen(true);
                                }}
                                className="rounded-lg border border-[var(--brand-border)] bg-[var(--brand-soft)] px-2.5 py-1.5 text-xs font-semibold text-[color:var(--brand-ink)] transition-colors hover:bg-[var(--brand-muted)]"
                              >
                                Revision Completed
                              </button>
                            ) : (
                              <span
                                className="rounded-md border border-red-200 bg-red-50 px-2 py-1 text-xs font-medium text-red-600"
                                title="Add a video link to request review"
                              >
                                Link required
                              </span>
                            ))}

                          <button
                            type="button"
                            onClick={() => handleEditClick(video.id)}
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 transition-colors hover:border-[var(--brand-border)] hover:bg-[var(--brand-soft)] hover:text-[color:var(--brand-ink)]"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                            Edit
                          </button>

                          <button
                            type="button"
                            onClick={() => {
                              setConfirmModal({
                                isOpen: true,
                                title: 'Delete Video',
                                description:
                                  'Are you sure you want to delete this video? This action cannot be undone.',
                                variant: 'danger',
                                confirmText: 'Delete',
                                onConfirm: () => {
                                  const form = document.getElementById(
                                    `delete-form-${video.id}`,
                                  ) as HTMLFormElement;
                                  form?.requestSubmit();
                                },
                              });
                            }}
                            aria-label={`Delete ${video.title}`}
                            className="inline-flex items-center justify-center rounded-lg border border-slate-200 bg-white p-1.5 text-slate-400 transition-colors hover:border-red-200 hover:bg-red-50 hover:text-red-600"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>

                          <form
                            id={`delete-form-${video.id}`}
                            action={deleteVideo}
                            className="hidden"
                          >
                            <input type="hidden" name="videoId" value={video.id} />
                            <input type="hidden" name="projectId" value={projectId} />
                          </form>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              );
            })
          ) : (
            <div className="flex flex-col items-center justify-center rounded-xl border-2 border-dashed border-slate-300/80 bg-slate-50/70 px-6 py-10 text-center">
              <div className="mb-3 rounded-full border border-slate-200 bg-white p-3 text-slate-400 shadow-2xs">
                <Film className="h-6 w-6" />
              </div>
              <h3 className="text-[15px] font-semibold text-slate-900">No videos yet</h3>
              <p className="mt-1 max-w-sm text-sm text-slate-500">
                Add a video title above to start tracking its production stage and deadline.
              </p>
            </div>
          )}
        </div>
      </FormSectionCard>

      {historyVideo && (
        <VideoHistoryModal
          videoId={historyVideo.id}
          videoTitle={historyVideo.title}
          isOpen={!!historyVideo}
          onClose={() => setHistoryVideo(null)}
        />
      )}

      <ConfirmationModal
        isOpen={confirmModal.isOpen}
        onClose={() => setConfirmModal(prev => ({ ...prev, isOpen: false }))}
        onConfirm={confirmModal.onConfirm}
        title={confirmModal.title}
        description={confirmModal.description}
        variant={confirmModal.variant}
        confirmText={confirmModal.confirmText}
      />

      {/* Mark Ready Dialog */}
      <Dialog open={isReadyDialogOpen} onOpenChange={setIsReadyDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Mark Revision as Completed</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <p className="text-sm text-slate-600">
              Entering completion notes helps the lecturer know what changes were made.
            </p>
            <Textarea
              placeholder="e.g. Adjusted audio level at 1:15, added requested title slide…"
              value={completionNotes}
              onChange={e => setCompletionNotes(e.target.value)}
              rows={4}
            />
          </div>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setIsReadyDialogOpen(false)}>
              Cancel
            </Button>
            <Button
              onClick={handleMarkReadySubmit}
              disabled={isActionSubmitting}
              className="bg-[var(--brand)] text-white hover:bg-[var(--brand-hover)]"
            >
              {isActionSubmitting ? 'Saving…' : 'Mark Completed'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
