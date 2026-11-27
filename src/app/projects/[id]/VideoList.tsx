'use client';

import { useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowDown,
  ArrowUp,
  Calendar,
  CalendarClock,
  Check,
  ChevronDown,
  Clock,
  ExternalLink,
  Film,
  Headphones,
  History as HistoryIcon,
  Lock,
  MoreHorizontal,
  Pencil,
  Plus,
  RotateCcw,
  Send,
  Sparkles,
  Trash2,
  User,
} from 'lucide-react';
import { toast } from 'sonner';
import {
  addVideoToProject,
  deleteVideo,
  moveVideo,
  quickUpdateVideoStatus,
  toggleVideoAudioDone,
  updateVideoDueDate,
} from './actions';
import SubmitButton from '@/components/SubmitButton';
import { MAIN_EDITOR_ROLE } from '@/lib/constants';
import { isProjectAiOnly, isVideoAi } from '@/lib/project-categories';
import { type Video, type Profile, type Assignment } from '@/lib/types';
import VideoEditDrawer from './VideoEditDrawer';
import VideoHistoryModal from './VideoHistoryModal';
import ScheduleDeadlinesModal from './ScheduleDeadlinesModal';
import ConfirmationModal from '@/components/ConfirmationModal';
import { StatusBadge } from '@/components/insight/StatusBadge';
import {
  daysUntil,
  deadlineFor,
  deadlineLabel,
  formatDateShort,
  hasOwnDeadline,
  toDateInput,
} from '@/lib/dates';
import { cn } from '@/lib/utils';
import {
  BRAND_BUTTON_CLASS,
  BRAND_GHOST_BUTTON_CLASS,
  FIELD_INPUT_CLASS,
  FormSectionCard,
} from '@/components/projects/FormPrimitives';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Textarea } from '@/components/ui/textarea';
import { Button } from '@/components/ui/button';

const STANDARD_STATUSES = [
  { value: 'Requested', label: 'Requested', dot: 'bg-slate-400' },
  { value: 'Scheduled for Taping', label: 'Scheduled for Taping', dot: 'bg-indigo-500' },
  { value: 'Video Editing', label: 'Video Editing', dot: 'bg-blue-500' },
  { value: 'Review', label: 'Review (sent to lecturer)', dot: 'bg-amber-500' },
  { value: 'Done', label: 'Done (approved)', dot: 'bg-emerald-500' },
] as const;

type VideoListProps = {
  videos: Video[];
  projectId: number;
  projectDueDate?: string | null;
  projectCategory: string;
  workScope: string[];
  profiles: Profile[];
  assignments: Assignment[];
  currentUserId: string | null;
  currentUserRole: string | null;
  initialFilterMine?: boolean;
};

export default function VideoList({
  videos,
  projectId,
  projectDueDate,
  projectCategory,
  workScope,
  profiles,
  assignments,
  currentUserId,
  currentUserRole,
  initialFilterMine = false,
}: VideoListProps) {
  const [drawerVideoId, setDrawerVideoId] = useState<number | null>(null);
  const [historyVideo, setHistoryVideo] = useState<{ id: number; title: string } | null>(null);
  const [isScheduleOpen, setIsScheduleOpen] = useState(false);

  // Inline due date popover state
  const [openDateVideoId, setOpenDateVideoId] = useState<number | null>(null);
  const [inlineDateValue, setInlineDateValue] = useState<string>('');
  const [savingDateVideoId, setSavingDateVideoId] = useState<number | null>(null);

  // Inline status menu, overflow menu & busy state
  const [openStatusVideoId, setOpenStatusVideoId] = useState<number | null>(null);
  const [openMenuVideoId, setOpenMenuVideoId] = useState<number | null>(null);
  const [busyVideoId, setBusyVideoId] = useState<number | null>(null);
  const [busyAudioVideoId, setBusyAudioVideoId] = useState<number | null>(null);

  // Quick-complete / Send-to-Review dialog (opens when moving to Review/Done with missing info)
  const [completionModal, setCompletionModal] = useState<{
    video: Video;
    targetStatus: 'Review' | 'Done';
    videoLink: string;
    minutes: string;
    seconds: string;
    sizeMb: string;
    engSub: boolean;
    idSub: boolean;
    notes: string;
  } | null>(null);
  const [submittingCompletion, setSubmittingCompletion] = useState(false);

  const [expandedNotes, setExpandedNotes] = useState<Record<number, boolean>>({});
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

  // Flow & permission rules
  const isSimpleFlow =
    projectCategory === 'Video Chapel' || projectCategory === 'Social Media';

  const projectAiOnly = isProjectAiOnly(workScope);
  const projectIncludesAi = workScope.includes('AI Video Editing');
  const projectHasTaping = workScope.includes('Taping');

  const hasSoundEngineerOrAudio =
    !isSimpleFlow &&
    !projectAiOnly &&
    (workScope.includes('Audio Editing') ||
      assignments.some(a => a.role === 'Sound Engineer'));

  const myProjectRoles = useMemo(
    () =>
      currentUserId
        ? assignments
            .filter(a => a.profiles?.id === currentUserId)
            .map(a => a.role)
        : [],
    [assignments, currentUserId],
  );

  const projectIdUserIds = useMemo(
    () =>
      assignments
        .filter(a => a.role === 'Instructional Designer' && a.profiles?.id)
        .map(a => a.profiles.id),
    [assignments],
  );

  const isAdmin = currentUserRole === 'Admin';
  const isGlobalId = currentUserRole === 'Instructional Designer';
  const isProjectId = currentUserId != null && projectIdUserIds.includes(currentUserId);
  const isProjectSoundEngineer = myProjectRoles.includes('Sound Engineer');

  const canMarkDone =
    isSimpleFlow ||
    projectCategory !== 'Course Video' ||
    projectIdUserIds.length === 0 ||
    isAdmin ||
    isProjectId;

  const canToggleAudio = isAdmin || isGlobalId || isProjectSoundEngineer;

  const isSoundEngineerOnly =
    !isAdmin &&
    !isGlobalId &&
    myProjectRoles.length > 0 &&
    myProjectRoles.every(r => r === 'Sound Engineer');

  const sortedVideos = useMemo(
    () =>
      [...videos].sort((a, b) => {
        if (
          a.position !== null &&
          a.position !== undefined &&
          b.position !== null &&
          b.position !== undefined
        ) {
          return a.position - b.position;
        }
        return a.id - b.id;
      }),
    [videos],
  );

  const projectMainEditor = assignments.find(a => a.role === MAIN_EDITOR_ROLE);
  const projectMainEditorId = projectMainEditor?.profiles?.id || null;
  const profileNameById = useMemo(
    () => new Map(profiles.map(p => [p.id, p.full_name])),
    [profiles],
  );

  // Multi-editor breakdown & filter state
  const editorCounts = useMemo(() => {
    const map = new Map<string, { id: string; name: string; count: number }>();
    for (const v of sortedVideos) {
      if (!v.main_editor_id) continue;
      const cur = map.get(v.main_editor_id) ?? {
        id: v.main_editor_id,
        name: profileNameById.get(v.main_editor_id) ?? 'Unknown',
        count: 0,
      };
      cur.count++;
      map.set(v.main_editor_id, cur);
    }
    return [...map.values()].sort((a, b) => b.count - a.count);
  }, [sortedVideos, profileNameById]);

  const myVideoCount = useMemo(
    () => (currentUserId ? sortedVideos.filter(v => v.main_editor_id === currentUserId).length : 0),
    [sortedVideos, currentUserId],
  );

  const needsAudioCount = useMemo(
    () =>
      sortedVideos.filter(
        v =>
          !isVideoAi(v, workScope) &&
          !v.audio_done &&
          v.status !== 'Review' &&
          v.status !== 'Done',
      ).length,
    [sortedVideos, workScope],
  );

  const [filterMode, setFilterMode] = useState<string>(() => {
    if (initialFilterMine && myVideoCount > 0 && myVideoCount < sortedVideos.length) {
      return 'mine';
    }
    if (isSoundEngineerOnly && needsAudioCount > 0) {
      return 'needs_audio';
    }
    return 'all';
  });

  const visibleVideos = useMemo(() => {
    if (filterMode === 'mine' && currentUserId) {
      return sortedVideos.filter(v => v.main_editor_id === currentUserId);
    }
    if (filterMode === 'needs_audio') {
      return sortedVideos.filter(
        v =>
          !isVideoAi(v, workScope) &&
          !v.audio_done &&
          v.status !== 'Review' &&
          v.status !== 'Done',
      );
    }
    if (filterMode.startsWith('editor:')) {
      const id = filterMode.slice('editor:'.length);
      return sortedVideos.filter(v => v.main_editor_id === id);
    }
    return sortedVideos;
  }, [filterMode, currentUserId, sortedVideos, workScope]);

  const showFilterBar =
    editorCounts.length >= 2 ||
    (myVideoCount > 0 && myVideoCount < sortedVideos.length) ||
    (hasSoundEngineerOrAudio && needsAudioCount > 0);

  const addVideoWithId = addVideoToProject.bind(null, projectId);
  const formRef = useRef<HTMLFormElement>(null);

  const doneCount = sortedVideos.filter(v => v.status === 'Done').length;

  const handleSaveInlineDate = async (videoId: number, nextDate: string | null) => {
    setSavingDateVideoId(videoId);
    const res = await updateVideoDueDate(videoId, projectId, nextDate);
    setSavingDateVideoId(null);
    if ('error' in res) toast.error(res.error);
    else {
      toast.success('Video deadline updated');
      setOpenDateVideoId(null);
    }
  };

  const handleAudioToggle = async (video: Video) => {
    setBusyAudioVideoId(video.id);
    const next = !video.audio_done;
    const res = await toggleVideoAudioDone(video.id, projectId, next);
    setBusyAudioVideoId(null);
    if ('error' in res) toast.error(res.error);
    else toast.success(next ? 'Audio marked as done' : 'Audio marked as pending');
  };

  const handleStatusSelect = async (video: Video, nextStatus: string) => {
    setOpenStatusVideoId(null);
    if (video.status === nextStatus) return;

    const hasLink = Boolean(video.video_link?.trim());
    const hasDuration = (video.duration_minutes ?? 0) > 0 || (video.duration_seconds ?? 0) > 0;
    const needsPrompt =
      (nextStatus === 'Review' && (!hasLink || !hasDuration)) ||
      (nextStatus === 'Done' && (isSimpleFlow ? !hasDuration : !hasLink || !hasDuration));

    if (needsPrompt && (nextStatus === 'Review' || nextStatus === 'Done')) {
      setCompletionModal({
        video,
        targetStatus: nextStatus,
        videoLink: video.video_link || '',
        minutes: video.duration_minutes ? String(video.duration_minutes) : '',
        seconds: video.duration_seconds ? String(video.duration_seconds) : '',
        sizeMb: video.video_size_mb ? String(video.video_size_mb) : '',
        engSub: video.has_english_subtitle,
        idSub: video.has_indonesian_subtitle,
        notes: '',
      });
      return;
    }

    setBusyVideoId(video.id);
    const res = await quickUpdateVideoStatus(projectId, video.id, nextStatus);
    setBusyVideoId(null);
    if ('error' in res) toast.error(res.error);
    else toast.success(`Moved to ${nextStatus}`);
  };

  const handleCompletionSubmit = async () => {
    if (!completionModal) return;
    const mins = Number(completionModal.minutes) || 0;
    const secs = Number(completionModal.seconds) || 0;
    const link = completionModal.videoLink.trim();
    const size = completionModal.sizeMb.trim() ? Number(completionModal.sizeMb) : null;

    if (!isSimpleFlow && !link) {
      toast.error('Please enter the Video Link.');
      return;
    }
    if (mins <= 0 && secs <= 0) {
      toast.error('Please enter the video Duration.');
      return;
    }

    setSubmittingCompletion(true);
    const res = await quickUpdateVideoStatus(
      projectId,
      completionModal.video.id,
      completionModal.targetStatus,
      {
        video_link: link,
        duration_minutes: mins,
        duration_seconds: secs,
        video_size_mb: Number.isFinite(size) ? size : null,
        has_english_subtitle: completionModal.engSub,
        has_indonesian_subtitle: completionModal.idSub,
        completion_notes: completionModal.notes,
      },
    );
    setSubmittingCompletion(false);

    if ('error' in res) {
      toast.error(res.error);
    } else {
      toast.success(
        completionModal.targetStatus === 'Done'
          ? 'Video marked as Done'
          : 'Sent to lecturer for review',
      );
      setCompletionModal(null);
    }
  };

  const drawerIndex = drawerVideoId != null
    ? visibleVideos.findIndex(v => v.id === drawerVideoId)
    : -1;
  const drawerVideo = drawerIndex >= 0 ? visibleVideos[drawerIndex] : null;

  return (
    <>
      <FormSectionCard
        icon={<Film className="h-4.5 w-4.5" />}
        title="Videos"
        description={
          isSimpleFlow
            ? 'Simple checklist — tick Done and record duration, size, and link.'
            : 'Click any status or date to update quickly, or click Edit for full details.'
        }
        accent="emerald"
        badge={`${doneCount}/${sortedVideos.length} Done`}
        action={
          sortedVideos.length >= 2 ? (
            <button
              type="button"
              onClick={() => setIsScheduleOpen(true)}
              className={cn(BRAND_GHOST_BUTTON_CLASS, 'px-3 py-1.5 text-xs')}
            >
              <CalendarClock className="h-3.5 w-3.5" />
              Set Deadlines
            </button>
          ) : undefined
        }
      >
        {/* Quick Add Video bar */}
        <form
          action={async formData => {
            await addVideoWithId(formData);
            formRef.current?.reset();
          }}
          ref={formRef}
          className="mb-4 flex flex-col gap-3 rounded-xl border border-slate-200/90 bg-slate-50/80 p-3.5 sm:flex-row sm:items-center"
        >
          <input
            type="text"
            name="title"
            placeholder="Add a new video title…"
            className={cn(FIELD_INPUT_CLASS, 'flex-1 bg-white py-2')}
            required
          />
          {projectIncludesAi && !projectAiOnly && !isSimpleFlow && (
            <label
              className="inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-lg border border-violet-200 bg-white px-3 py-2 text-xs font-semibold text-violet-800 hover:bg-violet-50"
              title="Mark new video as AI-made (no taping or sound engineer needed)"
            >
              <input
                type="checkbox"
                name="is_ai_video"
                className="h-3.5 w-3.5 rounded border-violet-300 accent-violet-600"
              />
              <Sparkles className="h-3.5 w-3.5 text-violet-600" />
              AI Video
            </label>
          )}
          <SubmitButton
            className={cn(BRAND_BUTTON_CLASS, 'shrink-0 px-4 py-2 text-sm')}
            pendingText="Adding…"
          >
            <Plus className="h-4 w-4" />
            Add Video
          </SubmitButton>
        </form>

        {/* Multi-editor & Audio filter pills */}
        {showFilterBar && (
          <div className="mb-4 flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setFilterMode('all')}
              className={cn(
                'rounded-full border px-3 py-1 text-xs font-semibold transition-colors',
                filterMode === 'all'
                  ? 'border-[var(--brand)] bg-[var(--brand-soft)] text-[color:var(--brand-ink)]'
                  : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50',
              )}
            >
              All ({sortedVideos.length})
            </button>

            {myVideoCount > 0 && myVideoCount < sortedVideos.length && (
              <button
                type="button"
                onClick={() => setFilterMode('mine')}
                className={cn(
                  'rounded-full border px-3 py-1 text-xs font-semibold transition-colors',
                  filterMode === 'mine'
                    ? 'border-[var(--brand)] bg-[var(--brand)] text-white'
                    : 'border-[var(--brand-border)] bg-[var(--brand-soft)] text-[color:var(--brand-ink)] hover:bg-[var(--brand-muted)]',
                )}
              >
                My videos ({myVideoCount})
              </button>
            )}

            {hasSoundEngineerOrAudio && needsAudioCount > 0 && (
              <button
                type="button"
                onClick={() => setFilterMode('needs_audio')}
                className={cn(
                  'inline-flex items-center gap-1 rounded-full border px-3 py-1 text-xs font-semibold transition-colors',
                  filterMode === 'needs_audio'
                    ? 'border-violet-600 bg-violet-600 text-white'
                    : 'border-violet-200 bg-violet-50 text-violet-800 hover:bg-violet-100',
                )}
              >
                <Headphones className="h-3 w-3" />
                Needs audio ({needsAudioCount})
              </button>
            )}

            {editorCounts.length >= 2 &&
              editorCounts.map(ed => {
                if (ed.id === currentUserId) return null;
                const key = `editor:${ed.id}`;
                const firstName = ed.name.split(' ')[0];
                return (
                  <button
                    key={ed.id}
                    type="button"
                    onClick={() => setFilterMode(key)}
                    className={cn(
                      'rounded-full border px-3 py-1 text-xs font-medium transition-colors',
                      filterMode === key
                        ? 'border-slate-800 bg-slate-800 text-white'
                        : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50',
                    )}
                  >
                    {firstName} ({ed.count})
                  </button>
                );
              })}
          </div>
        )}

        {/* Video rows */}
        <div className="space-y-3">
          {visibleVideos.length > 0 ? (
            visibleVideos.map(video => {
              const globalIndex = sortedVideos.findIndex(v => v.id === video.id);
              const editorName = video.main_editor_id
                ? profileNameById.get(video.main_editor_id) ?? 'Unknown'
                : null;
              const isMine = currentUserId != null && video.main_editor_id === currentUserId;
              const canEditThisVideoStatus = !isSoundEngineerOnly || isMine;

              const deadline = deadlineFor(video, { due_date: projectDueDate });
              const ownDeadline = hasOwnDeadline(video);
              const isWaitingOnLecturer = video.status === 'Review';
              const remaining =
                video.status === 'Done' || isWaitingOnLecturer ? null : daysUntil(deadline);
              const isOverdue = remaining != null && remaining < 0;
              const hasDuration = Boolean(video.duration_minutes || video.duration_seconds);
              const videoIsAi = isVideoAi(video, workScope);
              const showAudioForRow = hasSoundEngineerOrAudio && !videoIsAi;
              const rowStatuses = STANDARD_STATUSES.filter(
                st => st.value !== 'Scheduled for Taping' || (!videoIsAi && projectHasTaping),
              );
              const audioEffectiveDone =
                Boolean(video.audio_done) || video.status === 'Review' || video.status === 'Done';

              return (
                <div
                  key={video.id}
                  className={cn(
                    'flex gap-4 rounded-xl border border-slate-200/90 bg-white px-5 py-4 transition-all hover:border-slate-300 hover:shadow-2xs',
                    isMine && editorCounts.length >= 2 && 'border-l-4 border-l-[var(--brand)]',
                  )}
                >
                  {/* Order Controls */}
                  <div className="flex shrink-0 flex-col items-center justify-center gap-0.5 border-r border-slate-200/70 pr-3.5">
                    <span className="font-mono text-[11px] font-semibold text-slate-400">
                      {String(globalIndex + 1).padStart(2, '0')}
                    </span>
                    <div className="flex flex-col">
                      <form action={moveVideo}>
                        <input type="hidden" name="videoId" value={video.id} />
                        <input type="hidden" name="projectId" value={projectId} />
                        <input type="hidden" name="direction" value="up" />
                        <SubmitButton
                          className="rounded p-0.5 text-slate-300 transition-colors hover:bg-slate-100 hover:text-slate-700 disabled:opacity-20"
                          pendingText="↑"
                          disabled={globalIndex === 0}
                        >
                          <ArrowUp className="h-3.5 w-3.5" />
                        </SubmitButton>
                      </form>
                      <form action={moveVideo}>
                        <input type="hidden" name="videoId" value={video.id} />
                        <input type="hidden" name="projectId" value={projectId} />
                        <input type="hidden" name="direction" value="down" />
                        <SubmitButton
                          className="rounded p-0.5 text-slate-300 transition-colors hover:bg-slate-100 hover:text-slate-700 disabled:opacity-20"
                          pendingText="↓"
                          disabled={globalIndex === sortedVideos.length - 1}
                        >
                          <ArrowDown className="h-3.5 w-3.5" />
                        </SubmitButton>
                      </form>
                    </div>
                  </div>

                  {/* Main Card Content */}
                  <div className="min-w-0 flex-1 space-y-2.5">
                    {/* Row 1: Title on left; clean Status + Edit + Overflow menu on right */}
                    <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
                      <div className="flex min-w-0 flex-wrap items-center gap-2">
                        <p className="text-[15px] font-semibold leading-snug text-slate-900 [overflow-wrap:anywhere]">
                          {video.title}
                        </p>
                        {isMine && editorCounts.length >= 2 && (
                          <span className="rounded-full bg-[var(--brand-soft)] px-2 py-0.25 text-[10px] font-semibold text-[color:var(--brand-ink)]">
                            Mine
                          </span>
                        )}
                        {videoIsAi && !isSimpleFlow && (
                          <span
                            className="inline-flex items-center gap-0.5 rounded-full border border-violet-200 bg-violet-50 px-2 py-0.25 text-[10px] font-semibold text-violet-700"
                            title="AI-produced video (no taping or sound engineer needed)"
                          >
                            <Sparkles className="h-2.5 w-2.5" />
                            AI
                          </span>
                        )}
                        {video.video_link && (
                          <a
                            href={video.video_link}
                            target="_blank"
                            rel="noopener noreferrer"
                            title="Open video link"
                            className="inline-flex items-center rounded-md p-1 text-[color:var(--brand)] transition-colors hover:bg-[var(--brand-soft)]"
                          >
                            <ExternalLink className="h-3.5 w-3.5" />
                          </a>
                        )}
                      </div>

                      {/* Right actions: Status + Edit + compact `···` menu (History & Delete) */}
                      <div className="flex shrink-0 items-center gap-2">
                        {isSimpleFlow && canEditThisVideoStatus ? (
                          <button
                            type="button"
                            disabled={busyVideoId === video.id}
                            onClick={() =>
                              handleStatusSelect(
                                video,
                                video.status === 'Done' ? 'Video Editing' : 'Done',
                              )
                            }
                            className={cn(
                              'inline-flex items-center gap-1.5 rounded-lg border px-3 py-1 text-xs font-semibold transition-colors disabled:opacity-50',
                              video.status === 'Done'
                                ? 'border-emerald-300 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                                : 'border-slate-300 bg-white text-slate-700 hover:border-emerald-400 hover:bg-emerald-50 hover:text-emerald-800',
                            )}
                          >
                            <Check
                              className={cn(
                                'h-3.5 w-3.5',
                                video.status !== 'Done' && 'opacity-40',
                              )}
                            />
                            {busyVideoId === video.id
                              ? 'Saving…'
                              : video.status === 'Done'
                                ? 'Done'
                                : 'Mark Done'}
                          </button>
                        ) : canEditThisVideoStatus ? (
                          <Popover
                            open={openStatusVideoId === video.id}
                            onOpenChange={open => setOpenStatusVideoId(open ? video.id : null)}
                          >
                            <PopoverTrigger asChild>
                              <button
                                type="button"
                                disabled={busyVideoId === video.id}
                                className="inline-flex items-center gap-1 rounded-full transition-opacity hover:opacity-85 disabled:opacity-50"
                                title="Click to change status"
                              >
                                <StatusBadge status={video.status} />
                                <ChevronDown className="h-3.5 w-3.5 text-slate-400" />
                              </button>
                            </PopoverTrigger>
                            <PopoverContent align="end" className="w-56 p-1.5">
                              <p className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wide text-slate-400">
                                Move to stage
                              </p>
                              {rowStatuses.map(st => {
                                const isCurrent = video.status === st.value;
                                const isLockedDone = st.value === 'Done' && !canMarkDone;
                                return (
                                  <button
                                    key={st.value}
                                    type="button"
                                    disabled={isLockedDone}
                                    title={
                                      isLockedDone
                                        ? 'Done is set by lecturer approval or the project Instructional Designer'
                                        : undefined
                                    }
                                    onClick={() => handleStatusSelect(video, st.value)}
                                    className={cn(
                                      'flex w-full items-center justify-between gap-2 rounded-md px-2.5 py-1.5 text-left text-xs font-medium transition-colors',
                                      isCurrent
                                        ? 'bg-[var(--brand-soft)] font-semibold text-[color:var(--brand-ink)]'
                                        : 'text-slate-700 hover:bg-slate-100',
                                      isLockedDone && 'cursor-not-allowed opacity-45 hover:bg-transparent',
                                    )}
                                  >
                                    <span className="flex items-center gap-2">
                                      <span className={cn('h-2 w-2 rounded-full', st.dot)} />
                                      {st.label}
                                    </span>
                                    {isLockedDone ? (
                                      <Lock className="h-3 w-3 text-slate-400" />
                                    ) : isCurrent ? (
                                      <Check className="h-3.5 w-3.5" />
                                    ) : null}
                                  </button>
                                );
                              })}
                              {!canMarkDone && (
                                <p className="mt-1 border-t border-slate-100 px-2 pt-1.5 text-[10px] leading-snug text-slate-400">
                                  Done is set when the lecturer approves, or by the project&rsquo;s ID.
                                </p>
                              )}
                            </PopoverContent>
                          </Popover>
                        ) : (
                          <StatusBadge status={video.status} />
                        )}

                        <button
                          type="button"
                          onClick={() => setDrawerVideoId(video.id)}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1 text-xs font-semibold text-slate-700 transition-colors hover:border-[var(--brand-border)] hover:bg-[var(--brand-soft)] hover:text-[color:var(--brand-ink)]"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                          Edit
                        </button>

                        {/* Overflow menu for secondary actions (History & Delete) */}
                        <Popover
                          open={openMenuVideoId === video.id}
                          onOpenChange={open => setOpenMenuVideoId(open ? video.id : null)}
                        >
                          <PopoverTrigger asChild>
                            <button
                              type="button"
                              aria-label={`More actions for ${video.title}`}
                              className="inline-flex items-center justify-center rounded-lg border border-slate-200 bg-white p-1.5 text-slate-500 transition-colors hover:border-slate-300 hover:bg-slate-50 hover:text-slate-800"
                            >
                              <MoreHorizontal className="h-4 w-4" />
                            </button>
                          </PopoverTrigger>
                          <PopoverContent align="end" className="w-44 p-1">
                            <button
                              type="button"
                              onClick={() => {
                                setOpenMenuVideoId(null);
                                setHistoryVideo({ id: video.id, title: video.title });
                              }}
                              className="flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-left text-xs font-medium text-slate-700 transition-colors hover:bg-slate-100"
                            >
                              <HistoryIcon className="h-3.5 w-3.5 text-slate-400" />
                              Revision History
                            </button>
                            {!isSoundEngineerOnly && (
                              <button
                                type="button"
                                onClick={() => {
                                  setOpenMenuVideoId(null);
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
                                className="flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-left text-xs font-medium text-red-600 transition-colors hover:bg-red-50"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                                Delete Video
                              </button>
                            )}
                          </PopoverContent>
                        </Popover>

                        {!isSoundEngineerOnly && (
                          <form
                            id={`delete-form-${video.id}`}
                            action={deleteVideo}
                            className="hidden"
                          >
                            <input type="hidden" name="videoId" value={video.id} />
                            <input type="hidden" name="projectId" value={projectId} />
                          </form>
                        )}
                      </div>
                    </div>

                    {/* Row 2: Metadata on left; parallel Audio pill calmly anchored on right */}
                    <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 text-xs text-slate-500">
                      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                        <span className="inline-flex items-center gap-1.5 text-slate-700">
                          <User className="h-3.5 w-3.5 text-slate-400" />
                          {editorName ?? (
                            <span className="italic text-slate-400">from project</span>
                          )}
                        </span>

                        <span aria-hidden className="text-slate-300">·</span>

                        {/* 1-click inline due-date popover */}
                        <Popover
                          open={openDateVideoId === video.id}
                          onOpenChange={open => {
                            if (open) {
                              setOpenDateVideoId(video.id);
                              setInlineDateValue(toDateInput(video.due_date));
                            } else {
                              setOpenDateVideoId(null);
                            }
                          }}
                        >
                          <PopoverTrigger asChild>
                            <button
                              type="button"
                              className={cn(
                                '-mx-1 inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 transition-colors hover:bg-slate-100',
                                isOverdue
                                  ? 'font-semibold text-red-600'
                                  : isWaitingOnLecturer
                                    ? 'text-blue-700'
                                    : 'text-slate-600',
                              )}
                              title={
                                ownDeadline
                                  ? 'Custom video deadline — click to edit'
                                  : 'Using project deadline — click to set a custom date'
                              }
                            >
                              <Calendar className="h-3.5 w-3.5 text-slate-400" />
                              {deadline ? (
                                <>
                                  Due {formatDateShort(deadline)}
                                  {isWaitingOnLecturer ? (
                                    <span className="font-medium text-blue-600">
                                      · awaiting lecturer
                                    </span>
                                  ) : remaining != null ? (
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
                                  ) : null}
                                </>
                              ) : (
                                <span className="text-slate-400">Set due date</span>
                              )}
                            </button>
                          </PopoverTrigger>
                          <PopoverContent align="start" className="w-64 p-3">
                            <div className="space-y-2.5">
                              <div className="flex items-center justify-between">
                                <span className="text-xs font-semibold text-slate-800">
                                  Video deadline
                                </span>
                                {ownDeadline && (
                                  <button
                                    type="button"
                                    disabled={savingDateVideoId === video.id}
                                    onClick={() => handleSaveInlineDate(video.id, null)}
                                    className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-500 hover:text-slate-900"
                                  >
                                    <RotateCcw className="h-3 w-3" />
                                    Use project date
                                  </button>
                                )}
                              </div>
                              <input
                                type="date"
                                value={inlineDateValue}
                                onChange={e => setInlineDateValue(e.target.value)}
                                className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-[var(--brand)] focus:outline-none"
                              />
                              <div className="flex items-center justify-between gap-2 pt-0.5">
                                <span className="truncate text-[11px] text-slate-400">
                                  Project: {projectDueDate ? formatDateShort(projectDueDate) : 'none'}
                                </span>
                                <Button
                                  size="sm"
                                  disabled={savingDateVideoId === video.id}
                                  onClick={() =>
                                    handleSaveInlineDate(
                                      video.id,
                                      inlineDateValue.trim() ? inlineDateValue.trim() : null,
                                    )
                                  }
                                  className="h-7 bg-[var(--brand)] px-2.5 text-xs text-white hover:bg-[var(--brand-hover)]"
                                >
                                  {savingDateVideoId === video.id ? 'Saving…' : 'Save'}
                                </Button>
                              </div>
                            </div>
                          </PopoverContent>
                        </Popover>

                        <span aria-hidden className="text-slate-300">·</span>

                        <span className="inline-flex items-center gap-1 tabular-nums text-slate-600">
                          <Clock className="h-3.5 w-3.5 text-slate-400" />
                          {hasDuration
                            ? `${video.duration_minutes || 0}m ${video.duration_seconds || 0}s`
                            : 'No duration'}
                        </span>

                        {video.video_size_mb ? (
                          <>
                            <span aria-hidden className="text-slate-300">·</span>
                            <span className="tabular-nums text-slate-500">
                              {video.video_size_mb} MB
                            </span>
                          </>
                        ) : null}

                        {video.delivered_at && (
                          <>
                            <span aria-hidden className="text-slate-300">·</span>
                            <span className="inline-flex items-center gap-1 text-slate-500">
                              <Send className="h-3 w-3 text-slate-400" />
                              Sent {formatDateShort(video.delivered_at)}
                            </span>
                          </>
                        )}
                      </div>

                      {/* Parallel Audio pill sits calmly on Row 2 right (never crowds Row 1) */}
                      {showAudioForRow && video.status !== 'Done' && (
                        canToggleAudio ? (
                          <button
                            type="button"
                            disabled={
                              busyAudioVideoId === video.id ||
                              video.status === 'Review'
                            }
                            onClick={() => handleAudioToggle(video)}
                            title={
                              video.status === 'Review'
                                ? 'Audio automatically marked done on Review'
                                : audioEffectiveDone
                                  ? 'Click to mark audio pending'
                                  : 'Click when audio editing is finished'
                            }
                            className={cn(
                              'inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold transition-colors disabled:opacity-70',
                              audioEffectiveDone
                                ? 'border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                                : 'border-violet-200 bg-violet-50 text-violet-800 hover:bg-violet-100',
                            )}
                          >
                            <Headphones className="h-3 w-3" />
                            {busyAudioVideoId === video.id
                              ? 'Saving…'
                              : audioEffectiveDone
                                ? 'Audio done'
                                : 'Audio pending'}
                          </button>
                        ) : (
                          <span
                            className={cn(
                              'inline-flex shrink-0 items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-medium',
                              audioEffectiveDone
                                ? 'border-emerald-200 bg-emerald-50/70 text-emerald-700'
                                : 'border-slate-200 bg-slate-50 text-slate-500',
                            )}
                            title="Audio status managed by Sound Engineer"
                          >
                            <Headphones className="h-3 w-3" />
                            {audioEffectiveDone ? 'Audio ready' : 'Audio pending'}
                          </span>
                        )
                      )}
                    </div>

                    {/* Row 3 (optional): Lecturer revision notes */}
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
                          <div className="flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50/80 px-3.5 py-2.5 text-sm text-amber-800">
                            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                            <div className="min-w-0 flex-1">
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <span className="text-[11px] font-semibold uppercase tracking-wide text-amber-900">
                                  Lecturer Feedback
                                </span>
                                {showAudioForRow && typeof video.audio_done === 'boolean' && (
                                  audioEffectiveDone ? (
                                    <button
                                      type="button"
                                      disabled={busyAudioVideoId === video.id}
                                      onClick={() => handleAudioToggle(video)}
                                      className="inline-flex items-center gap-1 rounded-md border border-amber-300 bg-white px-2 py-0.5 text-[11px] font-semibold text-amber-900 transition-colors hover:bg-amber-100 disabled:opacity-50"
                                      title="Flag this revision for the Sound Engineer so it appears in their queue"
                                    >
                                      <Headphones className="h-3 w-3 text-violet-600" />
                                      {busyAudioVideoId === video.id ? 'Flagging…' : 'Needs audio fix'}
                                    </button>
                                  ) : (
                                    <span className="inline-flex items-center gap-1 rounded-md border border-violet-200 bg-violet-50 px-2 py-0.5 text-[11px] font-semibold text-violet-800">
                                      <Headphones className="h-3 w-3" />
                                      Flagged for audio fix
                                    </span>
                                  )
                                )}
                              </div>
                              <div className="mt-1 whitespace-pre-wrap break-words text-sm">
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

                    {/* Row 3b (optional): Internal Notes */}
                    {video.notes && (
                      <div
                        className="truncate rounded-lg bg-slate-50 px-3 py-1.5 text-xs text-slate-500"
                        title={video.notes}
                      >
                        <span className="font-semibold text-slate-700">Note:</span>{' '}
                        {video.notes}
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
              <h3 className="text-[15px] font-semibold text-slate-900">
                {sortedVideos.length === 0 ? 'No videos yet' : 'No videos in this filter'}
              </h3>
              <p className="mt-1 max-w-sm text-sm text-slate-500">
                {sortedVideos.length === 0
                  ? 'Add a video title above to start tracking its progress and deadline.'
                  : 'Try switching back to All videos above.'}
              </p>
            </div>
          )}
        </div>
      </FormSectionCard>

      {/* Slide-Over Edit Drawer */}
      <VideoEditDrawer
        video={drawerVideo}
        videoIndex={drawerIndex}
        totalCount={visibleVideos.length}
        projectId={projectId}
        profiles={profiles}
        projectMainEditorId={projectMainEditorId}
        isSimpleFlow={isSimpleFlow}
        projectAiOnly={projectAiOnly}
        projectHasTaping={projectHasTaping}
        showAudioTrack={hasSoundEngineerOrAudio}
        canToggleAudio={canToggleAudio}
        canMarkDone={canMarkDone}
        canEditStatus={
          drawerVideo ? !isSoundEngineerOnly || drawerVideo.main_editor_id === currentUserId : true
        }
        onClose={() => setDrawerVideoId(null)}
        onNavigate={dir => {
          const nextIdx = dir === 'prev' ? drawerIndex - 1 : drawerIndex + 1;
          if (nextIdx >= 0 && nextIdx < visibleVideos.length) {
            setDrawerVideoId(visibleVideos[nextIdx].id);
          }
        }}
      />

      <ScheduleDeadlinesModal
        open={isScheduleOpen}
        onOpenChange={setIsScheduleOpen}
        projectId={projectId}
        projectDueDate={projectDueDate}
        videos={sortedVideos}
      />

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

      {/* Smart Send-to-Review / Complete Video modal */}
      <Dialog
        open={completionModal !== null}
        onOpenChange={open => { if (!open) setCompletionModal(null); }}
      >
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>
              {completionModal?.targetStatus === 'Done'
                ? 'Complete Video'
                : 'Send Video for Review'}
            </DialogTitle>
            <DialogDescription>
              {completionModal?.video.title} — fill in the final video details so runtime and delivery are tracked accurately.
            </DialogDescription>
          </DialogHeader>

          {completionModal && (
            <div className="space-y-4 py-2">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Duration <span className="text-red-500">*</span>
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <div className="relative">
                    <input
                      type="number"
                      min={0}
                      placeholder="0"
                      value={completionModal.minutes}
                      onChange={e =>
                        setCompletionModal(m => (m ? { ...m, minutes: e.target.value } : null))
                      }
                      className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-3 pr-10 text-sm focus:border-[var(--brand)] focus:outline-none"
                    />
                    <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs text-slate-400">
                      min
                    </span>
                  </div>
                  <div className="relative">
                    <input
                      type="number"
                      min={0}
                      max={59}
                      placeholder="0"
                      value={completionModal.seconds}
                      onChange={e =>
                        setCompletionModal(m => (m ? { ...m, seconds: e.target.value } : null))
                      }
                      className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-3 pr-10 text-sm focus:border-[var(--brand)] focus:outline-none"
                    />
                    <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs text-slate-400">
                      sec
                    </span>
                  </div>
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Video Link {!isSimpleFlow && <span className="text-red-500">*</span>}
                </label>
                <input
                  type="url"
                  placeholder="https://…"
                  value={completionModal.videoLink}
                  onChange={e =>
                    setCompletionModal(m => (m ? { ...m, videoLink: e.target.value } : null))
                  }
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-[var(--brand)] focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Video Size (MB) <span className="font-normal text-slate-400">(optional)</span>
                </label>
                <input
                  type="number"
                  step="0.01"
                  placeholder="e.g. 50.5"
                  value={completionModal.sizeMb}
                  onChange={e =>
                    setCompletionModal(m => (m ? { ...m, sizeMb: e.target.value } : null))
                  }
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-[var(--brand)] focus:outline-none"
                />
              </div>

              {!isSimpleFlow && (
                <>
                  <div className="flex flex-wrap gap-3">
                    <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-slate-700">
                      <input
                        type="checkbox"
                        checked={completionModal.engSub}
                        onChange={e =>
                          setCompletionModal(m => (m ? { ...m, engSub: e.target.checked } : null))
                        }
                        className="h-4 w-4 rounded border-slate-300 accent-[var(--brand)]"
                      />
                      English Subtitles
                    </label>
                    <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-slate-700">
                      <input
                        type="checkbox"
                        checked={completionModal.idSub}
                        onChange={e =>
                          setCompletionModal(m => (m ? { ...m, idSub: e.target.checked } : null))
                        }
                        className="h-4 w-4 rounded border-slate-300 accent-[var(--brand)]"
                      />
                      Indonesian Subtitles
                    </label>
                  </div>

                  {completionModal.targetStatus === 'Review' && (
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-slate-700">
                        Note for lecturer{' '}
                        <span className="font-normal text-slate-400">(optional)</span>
                      </label>
                      <Textarea
                        rows={2}
                        placeholder="e.g. Updated intro slide and audio levels…"
                        value={completionModal.notes}
                        onChange={e =>
                          setCompletionModal(m => (m ? { ...m, notes: e.target.value } : null))
                        }
                      />
                    </div>
                  )}
                </>
              )}
            </div>
          )}

          <DialogFooter>
            <Button
              variant="ghost"
              onClick={() => setCompletionModal(null)}
              disabled={submittingCompletion}
            >
              Cancel
            </Button>
            <Button
              onClick={handleCompletionSubmit}
              disabled={submittingCompletion}
              className="bg-[var(--brand)] text-white hover:bg-[var(--brand-hover)]"
            >
              {submittingCompletion
                ? 'Saving…'
                : completionModal?.targetStatus === 'Done'
                  ? 'Mark as Done'
                  : 'Send for Review'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
