'use client';

import { useActionState, useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Headphones,
  Lock,
  Sparkles,
} from 'lucide-react';
import { toast } from 'sonner';
import { Sheet, SheetContent, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { SearchableSelect } from '@/components/ui/searchable-select';
import SubmitButton from '@/components/SubmitButton';
import ConfirmationModal from '@/components/ConfirmationModal';
import {
  BRAND_BUTTON_CLASS,
  FIELD_INPUT_CLASS,
  FieldLabel,
} from '@/components/projects/FormPrimitives';
import { groupedProfiles } from '@/lib/roles';
import { toDateInput } from '@/lib/dates';
import { type Profile, type Video } from '@/lib/types';
import { cn } from '@/lib/utils';
import { toggleVideoAudioDone, updateVideo } from './actions';

const STANDARD_STAGES = [
  { value: 'Requested', short: 'Requested' },
  { value: 'Scheduled for Taping', short: 'Taping' },
  { value: 'Video Editing', short: 'Editing' },
  { value: 'Review', short: 'Review' },
  { value: 'Done', short: 'Done' },
] as const;

const LANGUAGE_OPTIONS = ['Indonesian', 'English', 'Others'] as const;
const INITIAL_STATE = { message: '', error: '' };

type Props = {
  video: Video | null;
  videoIndex: number;
  totalCount: number;
  projectId: number;
  profiles: Profile[];
  projectMainEditorId: string | null;
  isSimpleFlow: boolean;
  projectAiOnly: boolean;
  projectHasTaping: boolean;
  showAudioTrack: boolean;
  canToggleAudio: boolean;
  canMarkDone: boolean;
  canEditStatus: boolean;
  onClose: () => void;
  onNavigate: (direction: 'prev' | 'next') => void;
};

export default function VideoEditDrawer({
  video,
  videoIndex,
  totalCount,
  projectId,
  profiles,
  projectMainEditorId,
  isSimpleFlow,
  projectAiOnly,
  projectHasTaping,
  showAudioTrack,
  canToggleAudio,
  canMarkDone,
  canEditStatus,
  onClose,
  onNavigate,
}: Props) {
  return (
    <Sheet open={video !== null} onOpenChange={open => { if (!open) onClose(); }}>
      <SheetContent
        side="right"
        className="flex w-full flex-col gap-0 overflow-hidden p-0 sm:max-w-3xl lg:max-w-[840px]"
      >
        {video && (
          <DrawerFormBody
            key={`${video.id}-${video.status}-${video.due_date ?? ''}-${video.main_editor_id ?? ''}-${video.audio_done ?? false}-${video.is_ai_video ?? false}`}
            video={video}
            videoIndex={videoIndex}
            totalCount={totalCount}
            projectId={projectId}
            profiles={profiles}
            projectMainEditorId={projectMainEditorId}
            isSimpleFlow={isSimpleFlow}
            projectAiOnly={projectAiOnly}
            projectHasTaping={projectHasTaping}
            showAudioTrack={showAudioTrack}
            canToggleAudio={canToggleAudio}
            canMarkDone={canMarkDone}
            canEditStatus={canEditStatus}
            onClose={onClose}
            onNavigate={onNavigate}
          />
        )}
      </SheetContent>
    </Sheet>
  );
}

function DrawerFormBody({
  video,
  videoIndex,
  totalCount,
  projectId,
  profiles,
  projectMainEditorId,
  isSimpleFlow,
  projectAiOnly,
  projectHasTaping,
  showAudioTrack,
  canToggleAudio,
  canMarkDone,
  canEditStatus,
  onClose,
  onNavigate,
}: Omit<Props, 'video'> & { video: Video }) {
  const [state, action, isPending] = useActionState(updateVideo, INITIAL_STATE);
  const formRef = useRef<HTMLFormElement>(null);

  const [isDirty, setIsDirty] = useState(false);
  const [pendingAction, setPendingAction] = useState<(() => void) | null>(null);
  const [showEditorConfirm, setShowEditorConfirm] = useState(false);

  const [videoStatus, setVideoStatus] = useState(video.status);
  const [language, setLanguage] = useState(video.language || 'Indonesian');
  const [editorId, setEditorId] = useState(video.main_editor_id || projectMainEditorId || '');
  const [videoLink, setVideoLink] = useState(video.video_link || '');
  const [durationMinutes, setDurationMinutes] = useState(
    video.duration_minutes ? String(video.duration_minutes) : '',
  );
  const [durationSeconds, setDurationSeconds] = useState(
    video.duration_seconds ? String(video.duration_seconds) : '',
  );
  const [isAiVideo, setIsAiVideo] = useState(Boolean(video.is_ai_video) || projectAiOnly);
  const [audioSaving, setAudioSaving] = useState(false);

  const effectiveIsAi = projectAiOnly || isAiVideo;
  const visibleStages = STANDARD_STAGES.filter(
    s => s.value !== 'Scheduled for Taping' || (!effectiveIsAi && projectHasTaping),
  );

  const nameOf = (id: string) => profiles.find(p => p.id === id)?.full_name ?? 'Unassigned';
  const originalEditorId = video.main_editor_id || projectMainEditorId || '';
  const editorChanged = editorId !== originalEditorId;
  const divergesFromProject = Boolean(projectMainEditorId) && editorId !== projectMainEditorId;

  const requiresCompletionFields = videoStatus === 'Review' || videoStatus === 'Done';
  const missingLink = requiresCompletionFields && !isSimpleFlow && !videoLink.trim();
  const missingDuration =
    requiresCompletionFields &&
    (Number(durationMinutes) || 0) <= 0 &&
    (Number(durationSeconds) || 0) <= 0;

  useEffect(() => {
    if (!isPending && state?.message) {
      setIsDirty(false);
      toast.success('Video saved');
    } else if (!isPending && state?.error) {
      toast.error(state.error);
    }
  }, [isPending, state]);

  const guardDiscard = (next: () => void) => {
    if (isDirty) setPendingAction(() => next);
    else next();
  };

  const handleAudioToggle = async () => {
    setAudioSaving(true);
    const res = await toggleVideoAudioDone(video.id, projectId, !video.audio_done);
    setAudioSaving(false);
    if ('error' in res) toast.error(res.error);
    else toast.success(!video.audio_done ? 'Audio marked as done' : 'Audio marked as pending');
  };

  const activeStageIdx = visibleStages.findIndex(s => s.value === videoStatus);
  const audioEffectiveDone =
    Boolean(video.audio_done) || video.status === 'Review' || video.status === 'Done';
  const showAudioCard = showAudioTrack && !isSimpleFlow && !effectiveIsAi;

  const compactInput = cn(FIELD_INPUT_CLASS, 'bg-white py-2 text-sm');

  return (
    <>
      {/* Single-row compact sticky header */}
      <SheetHeader className="border-b border-slate-200 bg-slate-50/90 px-6 py-3.5 pr-12 text-left">
        <div className="flex flex-wrap items-center gap-2.5">
          <span className="rounded-md border border-slate-200 bg-white px-2 py-0.5 font-mono text-xs font-semibold text-slate-600">
            {String(videoIndex + 1).padStart(2, '0')} / {String(totalCount).padStart(2, '0')}
          </span>
          <div className="inline-flex items-center rounded-lg border border-slate-200 bg-white p-0.5">
            <button
              type="button"
              disabled={videoIndex <= 0}
              onClick={() => guardDiscard(() => onNavigate('prev'))}
              className="rounded-md p-1 text-slate-600 transition-colors hover:bg-slate-100 disabled:opacity-30"
              title="Previous video"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <button
              type="button"
              disabled={videoIndex >= totalCount - 1}
              onClick={() => guardDiscard(() => onNavigate('next'))}
              className="rounded-md p-1 text-slate-600 transition-colors hover:bg-slate-100 disabled:opacity-30"
              title="Next video"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
          <SheetTitle className="min-w-0 flex-1 truncate text-base font-bold text-slate-900">
            {video.title}
          </SheetTitle>
          {isDirty && (
            <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-semibold text-amber-800">
              Unsaved
            </span>
          )}
        </div>
      </SheetHeader>

      <form
        ref={formRef}
        action={action}
        onSubmit={event => {
          if (missingLink || missingDuration) {
            event.preventDefault();
            toast.error(
              missingLink && missingDuration
                ? 'Please add a Video Link and Duration first.'
                : missingLink
                  ? 'Please add a Video Link first.'
                  : 'Please enter the video Duration first.',
            );
            return;
          }
          if (editorChanged && !showEditorConfirm) {
            event.preventDefault();
            setShowEditorConfirm(true);
          }
        }}
        className="flex min-h-0 flex-1 flex-col"
      >
        <input type="hidden" name="videoId" value={video.id} />
        <input type="hidden" name="projectId" value={projectId} />
        <input type="hidden" name="status" value={videoStatus} />
        {!isSimpleFlow && <input type="hidden" name="is_ai_video_present" value="1" />}

        {/* Spacious, balanced body — fits without scrolling on standard viewports */}
        <div className="flex-1 space-y-5 overflow-y-auto px-6 py-5">
          {/* Top strip: Stage Picker + side-by-side AI & Audio toggles */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                Video Stage
              </span>
              {!canEditStatus ? (
                <span className="text-[11px] text-slate-500">View only for Sound Engineer</span>
              ) : !canMarkDone ? (
                <span className="text-[11px] text-slate-500">
                  Done is set by lecturer approval or the project&rsquo;s ID
                </span>
              ) : null}
            </div>

            {isSimpleFlow ? (
              <div className="grid grid-cols-2 gap-2.5">
                {[
                  { value: 'Video Editing', label: 'In Progress' },
                  { value: 'Done', label: 'Done' },
                ].map(opt => {
                  const selected =
                    opt.value === 'Done' ? videoStatus === 'Done' : videoStatus !== 'Done';
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      disabled={!canEditStatus}
                      onClick={() => {
                        setVideoStatus(opt.value);
                        setIsDirty(true);
                      }}
                      className={cn(
                        'flex items-center justify-center gap-2 rounded-xl border px-3 py-2 text-sm font-semibold transition-all disabled:cursor-not-allowed disabled:opacity-60',
                        selected
                          ? opt.value === 'Done'
                            ? 'border-emerald-500 bg-emerald-50 text-emerald-800 shadow-2xs'
                            : 'border-[var(--brand)] bg-[var(--brand-soft)] text-[color:var(--brand-ink)] shadow-2xs'
                          : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50',
                      )}
                    >
                      {selected && <Check className="h-4 w-4" />}
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            ) : (
              <div
                className={cn(
                  'grid gap-1 rounded-xl border border-slate-200 bg-slate-50 p-1',
                  visibleStages.length === 4 ? 'grid-cols-4' : 'grid-cols-5',
                )}
              >
                {visibleStages.map((stage, idx) => {
                  const isCurrent = videoStatus === stage.value;
                  const isPast = activeStageIdx > idx;
                  const isLockedDone = stage.value === 'Done' && !canMarkDone;
                  const disabled = !canEditStatus || isLockedDone;
                  return (
                    <button
                      key={stage.value}
                      type="button"
                      disabled={disabled}
                      title={
                        isLockedDone
                          ? 'Marked Done by lecturer approval or the project Instructional Designer'
                          : stage.value
                      }
                      onClick={() => {
                        setVideoStatus(stage.value);
                        setIsDirty(true);
                      }}
                      className={cn(
                        'flex items-center justify-center gap-1 rounded-lg px-2 py-2 text-xs font-semibold transition-all',
                        isCurrent
                          ? stage.value === 'Done'
                            ? 'bg-emerald-600 text-white shadow-xs'
                            : 'bg-[var(--brand)] text-white shadow-xs'
                          : isPast
                            ? 'bg-white text-slate-700 hover:bg-slate-100'
                            : 'text-slate-500 hover:bg-white hover:text-slate-800',
                        disabled && !isCurrent && 'cursor-not-allowed opacity-45 hover:bg-transparent',
                      )}
                    >
                      {isLockedDone && <Lock className="h-3 w-3" />}
                      {stage.short}
                    </button>
                  );
                })}
              </div>
            )}

            {/* Side-by-side AI Video & Audio Editing strip */}
            {!isSimpleFlow && (
              <div
                className={cn(
                  'grid grid-cols-1 gap-3',
                  showAudioCard && 'md:grid-cols-2',
                )}
              >
                {projectAiOnly ? (
                  <div className="flex items-center gap-2 rounded-xl border border-violet-200 bg-violet-50/70 px-3.5 py-2.5 text-xs text-violet-900">
                    <Sparkles className="h-4 w-4 shrink-0 text-violet-600" />
                    <span>
                      <strong>AI Video project</strong> — taping &amp; audio queue skipped for all videos.
                    </span>
                  </div>
                ) : (
                  <label className="flex cursor-pointer items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 transition-colors hover:border-violet-300">
                    <div className="flex min-w-0 items-center gap-2 text-xs">
                      <Sparkles
                        className={cn(
                          'h-4 w-4 shrink-0',
                          isAiVideo ? 'text-violet-600' : 'text-slate-400',
                        )}
                      />
                      <div className="min-w-0">
                        <p className="font-semibold text-slate-800">AI Video</p>
                        <p className="truncate text-[11px] text-slate-500">
                          No taping or sound engineer needed
                        </p>
                      </div>
                    </div>
                    <input
                      type="checkbox"
                      name="is_ai_video"
                      checked={isAiVideo}
                      onChange={e => {
                        setIsAiVideo(e.target.checked);
                        if (e.target.checked && videoStatus === 'Scheduled for Taping') {
                          setVideoStatus('Video Editing');
                        }
                        setIsDirty(true);
                      }}
                      className="h-4 w-4 shrink-0 rounded border-slate-300 accent-violet-600"
                    />
                  </label>
                )}

                {showAudioCard && (
                  <div className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50/80 px-3.5 py-2.5">
                    <div className="flex min-w-0 items-center gap-2 text-xs">
                      <Headphones className="h-4 w-4 shrink-0 text-slate-500" />
                      <div className="min-w-0">
                        <p className="font-semibold text-slate-800">Audio Editing</p>
                        <p className="truncate text-[11px] text-slate-500">
                          {audioEffectiveDone
                            ? video.status === 'Review' || video.status === 'Done'
                              ? 'Auto-completed on review'
                              : 'Audio marked ready'
                            : 'Waiting on sound engineer'}
                        </p>
                      </div>
                    </div>
                    {canToggleAudio ? (
                      <button
                        type="button"
                        disabled={audioSaving || video.status === 'Review' || video.status === 'Done'}
                        onClick={handleAudioToggle}
                        className={cn(
                          'inline-flex shrink-0 items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-semibold transition-colors disabled:opacity-60',
                          audioEffectiveDone
                            ? 'border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                            : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-100',
                        )}
                      >
                        <Check className={cn('h-3.5 w-3.5', !audioEffectiveDone && 'opacity-30')} />
                        {audioSaving
                          ? 'Saving…'
                          : audioEffectiveDone
                            ? 'Audio done'
                            : 'Mark done'}
                      </button>
                    ) : (
                      <span
                        className={cn(
                          'shrink-0 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold',
                          audioEffectiveDone
                            ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                            : 'border-slate-200 bg-white text-slate-500',
                        )}
                      >
                        {audioEffectiveDone ? 'Ready' : 'Pending'}
                      </span>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Revision notes banner if present */}
          {video.revision_notes && video.status !== 'Done' && (
            <div className="flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
              <div className="min-w-0 flex-1">
                <p className="font-semibold uppercase tracking-wide text-amber-900">
                  Lecturer Revision Notes
                </p>
                <p className="mt-0.5 whitespace-pre-wrap break-words text-sm">{video.revision_notes}</p>
              </div>
            </div>
          )}

          {/* Main 2-column form body */}
          <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
            {/* Left column: Basics & Ownership */}
            <div className="space-y-3.5">
              <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                Basics &amp; Assignment
              </h3>

              <div>
                <FieldLabel required>Title</FieldLabel>
                <input
                  type="text"
                  name="title"
                  defaultValue={video.title}
                  required
                  className={cn(compactInput, 'mt-1')}
                  onChange={() => setIsDirty(true)}
                />
              </div>

              <div>
                <FieldLabel>Video Editor</FieldLabel>
                <SearchableSelect
                  size="sm"
                  name="main_editor_id"
                  value={editorId}
                  onChange={val => {
                    setEditorId(val);
                    setIsDirty(true);
                  }}
                  clearable
                  placeholder="Unassigned"
                  searchPlaceholder="Search team members…"
                  triggerClassName="bg-white h-10"
                  className="mt-1"
                  groups={groupedProfiles(
                    profiles.filter(p => p.is_active !== false || p.id === originalEditorId),
                  ).map(group => ({
                    label: group.label,
                    labelClassName:
                      group.label === 'Digital Content Specialists'
                        ? 'bg-blue-50/70 text-blue-800'
                        : group.label === 'Instructional Designers'
                          ? 'bg-purple-50/70 text-purple-800'
                          : 'bg-amber-50/70 text-amber-800',
                    options: group.profiles.map(profile => ({
                      value: profile.id,
                      label: profile.full_name,
                      badge: profile.is_active === false ? 'Former staff' : undefined,
                      dotClass:
                        profile.role === 'Digital Content Specialist'
                          ? 'bg-blue-500'
                          : profile.role === 'Instructional Designer'
                            ? 'bg-purple-500'
                            : 'bg-amber-500',
                    })),
                  }))}
                />
                {divergesFromProject && (
                  <p className="mt-1 text-[11px] font-medium text-amber-800">
                    Overrides project editor ({nameOf(projectMainEditorId!)}). Credited to{' '}
                    {editorId ? nameOf(editorId) : 'nobody'}.
                  </p>
                )}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <FieldLabel hint="(opt)">Due Date</FieldLabel>
                  <input
                    type="date"
                    name="due_date"
                    defaultValue={toDateInput(video.due_date)}
                    className={cn(compactInput, 'mt-1 px-2.5')}
                    onChange={() => setIsDirty(true)}
                  />
                </div>

                <div>
                  <FieldLabel>Language</FieldLabel>
                  <input type="hidden" name="language" value={language} />
                  <div className="mt-1">
                    <Select
                      value={language}
                      onValueChange={val => {
                        setLanguage(val);
                        setIsDirty(true);
                      }}
                    >
                      <SelectTrigger className="h-10 bg-white text-sm font-medium">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {LANGUAGE_OPTIONS.map(lang => (
                          <SelectItem key={lang} value={lang}>
                            {lang}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </div>
              </div>

              <div>
                <FieldLabel>Notes</FieldLabel>
                <textarea
                  name="notes"
                  rows={2}
                  defaultValue={video.notes || ''}
                  placeholder="Internal notes for the team…"
                  className={cn(compactInput, 'mt-1 resize-y')}
                  onChange={() => setIsDirty(true)}
                />
              </div>
            </div>

            {/* Right column: Final Video & Delivery */}
            <div className="space-y-3.5 rounded-xl border border-slate-200 bg-slate-50/60 p-4">
              <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                Final Video &amp; Delivery
              </h3>

              <div>
                <div className="flex items-center justify-between">
                  <FieldLabel required={requiresCompletionFields && !isSimpleFlow}>
                    Video Link
                  </FieldLabel>
                  {videoLink.trim() && (
                    <a
                      href={videoLink.trim()}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-xs font-medium text-[color:var(--brand)] hover:underline"
                    >
                      Open link
                      <ExternalLink className="h-3 w-3" />
                    </a>
                  )}
                </div>
                <input
                  type="text"
                  name="video_link"
                  value={videoLink}
                  placeholder="https://…"
                  className={cn(
                    compactInput,
                    'mt-1',
                    missingLink && 'border-amber-400 focus:border-amber-500',
                  )}
                  onChange={e => {
                    setVideoLink(e.target.value);
                    setIsDirty(true);
                  }}
                />
              </div>

              <div>
                <FieldLabel required={requiresCompletionFields}>Duration</FieldLabel>
                <div className="mt-1 grid grid-cols-2 gap-2.5">
                  <div className="relative">
                    <input
                      type="number"
                      min={0}
                      name="duration_minutes"
                      placeholder="0"
                      value={durationMinutes}
                      className={cn(
                        compactInput,
                        'pr-10',
                        missingDuration && 'border-amber-400 focus:border-amber-500',
                      )}
                      onChange={e => {
                        setDurationMinutes(e.target.value);
                        setIsDirty(true);
                      }}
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
                      name="duration_seconds"
                      placeholder="0"
                      value={durationSeconds}
                      className={cn(
                        compactInput,
                        'pr-10',
                        missingDuration && 'border-amber-400 focus:border-amber-500',
                      )}
                      onChange={e => {
                        setDurationSeconds(e.target.value);
                        setIsDirty(true);
                      }}
                    />
                    <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs text-slate-400">
                      sec
                    </span>
                  </div>
                </div>
              </div>

              <div>
                <FieldLabel>Video Size (MB)</FieldLabel>
                <input
                  type="number"
                  name="video_size_mb"
                  step="0.01"
                  placeholder="e.g. 50.5"
                  defaultValue={video.video_size_mb || ''}
                  className={cn(compactInput, 'mt-1')}
                  onChange={() => setIsDirty(true)}
                />
              </div>

              {!isSimpleFlow && (
                <div className="space-y-1.5 pt-0.5">
                  <FieldLabel>Subtitles</FieldLabel>
                  <div className="grid grid-cols-2 gap-2">
                    <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:border-slate-300">
                      <input
                        type="checkbox"
                        name="has_english_subtitle"
                        defaultChecked={video.has_english_subtitle}
                        onChange={() => setIsDirty(true)}
                        className="h-3.5 w-3.5 rounded border-slate-300 accent-[var(--brand)]"
                      />
                      English
                    </label>
                    <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:border-slate-300">
                      <input
                        type="checkbox"
                        name="has_indonesian_subtitle"
                        defaultChecked={video.has_indonesian_subtitle}
                        onChange={() => setIsDirty(true)}
                        className="h-3.5 w-3.5 rounded border-slate-300 accent-[var(--brand)]"
                      />
                      Indonesian
                    </label>
                  </div>
                </div>
              )}
            </div>
          </div>

          {(missingLink || missingDuration) && (
            <div className="flex items-center gap-2 rounded-lg border border-amber-300 bg-amber-50 px-3.5 py-2 text-xs font-medium text-amber-900">
              <AlertCircle className="h-4 w-4 shrink-0 text-amber-600" />
              <span>
                To set status to <strong>{videoStatus}</strong>, please fill in{' '}
                {missingLink && missingDuration
                  ? 'both Video Link and Duration'
                  : missingLink
                    ? 'the Video Link'
                    : 'the video Duration'}
                .
              </span>
            </div>
          )}
        </div>

        {/* Sticky footer */}
        <div className="flex items-center justify-end gap-2.5 border-t border-slate-200 bg-slate-50/90 px-6 py-3">
          <button
            type="button"
            onClick={() => guardDiscard(onClose)}
            className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 transition-colors hover:bg-slate-50"
          >
            Close
          </button>
          <SubmitButton
            className={cn(BRAND_BUTTON_CLASS, 'px-4 py-2 text-sm')}
            pendingText="Saving…"
            disabled={!isDirty}
          >
            Save Changes
          </SubmitButton>
        </div>
      </form>

      <ConfirmationModal
        isOpen={pendingAction !== null}
        onClose={() => setPendingAction(null)}
        onConfirm={() => {
          const fn = pendingAction;
          setPendingAction(null);
          setIsDirty(false);
          fn?.();
        }}
        title="Unsaved Changes"
        description="You have unsaved changes on this video. Discard them?"
        variant="warning"
        confirmText="Discard"
      />

      <ConfirmationModal
        isOpen={showEditorConfirm}
        onClose={() => setShowEditorConfirm(false)}
        onConfirm={() => {
          formRef.current?.requestSubmit();
        }}
        title="Change who is credited for this video?"
        variant="warning"
        confirmText="Save change"
        description={
          <>
            <p>
              Editing credit in analytics comes from each video individually, so this changes the
              Editor Scorecard, runtime totals, and on-time figures for both people.
            </p>
            <p className="rounded-lg bg-gray-50 p-3 text-gray-700">
              <span className="font-medium text-gray-900">{video.title}</span> moves from{' '}
              <span className="font-medium text-gray-900">
                {originalEditorId ? nameOf(originalEditorId) : 'nobody'}
              </span>{' '}
              to{' '}
              <span className="font-medium text-gray-900">
                {editorId ? nameOf(editorId) : 'nobody'}
              </span>
              .
            </p>
          </>
        }
      />
    </>
  );
}
