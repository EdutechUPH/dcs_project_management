'use client';

import { useActionState, useRef, useEffect, useState } from 'react';
import { AlertCircle } from 'lucide-react';
import { toast } from 'sonner';
import { updateVideo } from './actions';
import { type Video, type Profile } from '@/lib/types';
import { groupedProfiles } from '@/lib/roles';
import SubmitButton from '@/components/SubmitButton';
import ConfirmationModal from '@/components/ConfirmationModal';
import { cn } from '@/lib/utils';
import {
  BRAND_BUTTON_CLASS,
  FIELD_INPUT_CLASS,
  FieldLabel,
} from '@/components/projects/FormPrimitives';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { SearchableSelect } from '@/components/ui/searchable-select';

type VideoEditFormProps = {
  video: Video;
  projectId: number;
  profiles: Profile[];
  projectMainEditorId: string | null;
  onCancel: () => void;
  onDirtyChange?: (isDirty: boolean) => void;
};

const videoStatusOptions = [
  { value: 'Requested', dotClass: 'bg-slate-400' },
  { value: 'Scheduled for Taping', dotClass: 'bg-indigo-500' },
  { value: 'Audio Editing', dotClass: 'bg-purple-500' },
  { value: 'Video Editing', dotClass: 'bg-blue-500' },
  { value: 'Review', dotClass: 'bg-amber-500' },
  { value: 'Done', dotClass: 'bg-emerald-500' },
];
const languageOptions = ['Indonesian', 'English', 'Others'];

const initialState = { message: '', error: '' };

export default function VideoEditForm({
  video,
  projectId,
  profiles,
  projectMainEditorId,
  onCancel,
  onDirtyChange,
}: VideoEditFormProps) {
  const [state, action, isPending] = useActionState(updateVideo, initialState);
  const formRef = useRef<HTMLFormElement>(null);
  const [isDirty, setIsDirty] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [isFeedbackExpanded, setIsFeedbackExpanded] = useState(false);

  // Editing credit is read from this video's own editor (AI_README §8), so a change here
  // silently moves who gets credited for it. Tracked in state to warn before saving.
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
  const [showEditorConfirm, setShowEditorConfirm] = useState(false);

  const requiresCompletionFields = videoStatus === 'Review' || videoStatus === 'Done';
  const missingLink = requiresCompletionFields && !videoLink.trim();
  const missingDuration =
    requiresCompletionFields &&
    (Number(durationMinutes) || 0) <= 0 &&
    (Number(durationSeconds) || 0) <= 0;

  const nameOf = (id: string) => profiles.find(p => p.id === id)?.full_name ?? 'Unassigned';
  const originalEditorId = video.main_editor_id || projectMainEditorId || '';
  const editorChanged = editorId !== originalEditorId;
  const divergesFromProject = Boolean(projectMainEditorId) && editorId !== projectMainEditorId;

  useEffect(() => {
    onDirtyChange?.(isDirty);
  }, [isDirty, onDirtyChange]);

  useEffect(() => {
    if (!isPending && state?.message) {
      setIsDirty(false);
      toast.success('Video details saved successfully');
    } else if (!isPending && state?.error) {
      toast.error(state.error);
    }
  }, [isPending, state]);

  const handleFieldChange = () => setIsDirty(true);

  const handleCancelClick = () => {
    if (isDirty) setShowConfirm(true);
    else onCancel();
  };

  return (
    <>
      <form
        key={JSON.stringify(video)}
        action={action}
        ref={formRef}
        onSubmit={event => {
          if (missingLink || missingDuration) {
            event.preventDefault();
            const msg =
              missingLink && missingDuration
                ? 'Please add a Video Link and Duration before moving this video to Review or Done.'
                : missingLink
                  ? 'Please add a Video Link before moving this video to Review or Done.'
                  : 'Please enter the video Duration before moving this video to Review or Done.';
            toast.error(msg);
            return;
          }
          // Only a change of editor needs confirming; every other field is harmless.
          if (editorChanged && !showEditorConfirm) {
            event.preventDefault();
            setShowEditorConfirm(true);
          }
        }}
        className="space-y-5 rounded-xl border border-[var(--brand-border)] bg-[var(--brand-soft)] p-5"
      >
        <input type="hidden" name="videoId" value={video.id} />
        <input type="hidden" name="projectId" value={projectId} />

        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--brand-border)] pb-3">
          <h3 className="text-[15px] font-semibold text-slate-900">Editing Video Details</h3>
          {isDirty && (
            <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-semibold text-amber-800">
              Unsaved changes
            </span>
          )}
        </div>

        {/* Feedback Alert in Edit Mode */}
        {video.revision_notes &&
          video.status !== 'Done' &&
          (() => {
            const isLong = video.revision_notes.length > 200;
            const text =
              isLong && !isFeedbackExpanded
                ? video.revision_notes.slice(0, 200) + '…'
                : video.revision_notes;
            return (
              <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                <div className="min-w-0 flex-1">
                  <span className="mb-0.5 block text-xs font-semibold uppercase tracking-wide text-amber-900">
                    Lecturer Feedback
                  </span>
                  <div className="whitespace-pre-wrap break-words">{text}</div>
                  {isLong && (
                    <button
                      type="button"
                      onClick={() => setIsFeedbackExpanded(!isFeedbackExpanded)}
                      className="mt-1.5 text-xs font-semibold text-amber-900 underline decoration-dotted hover:text-amber-950"
                    >
                      {isFeedbackExpanded ? 'Show Less' : 'Show More'}
                    </button>
                  )}
                </div>
              </div>
            );
          })()}

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {/* Title */}
          <div>
            <FieldLabel required>Title</FieldLabel>
            <input
              type="text"
              name="title"
              defaultValue={video.title}
              className={cn(FIELD_INPUT_CLASS, 'mt-1.5 bg-white')}
              required
              onChange={handleFieldChange}
            />
          </div>

          {/* Status */}
          <div>
            <FieldLabel>Status</FieldLabel>
            <input type="hidden" name="status" value={videoStatus} />
            <div className="mt-1.5">
              <Select
                value={videoStatus}
                onValueChange={val => {
                  setVideoStatus(val);
                  handleFieldChange();
                }}
              >
                <SelectTrigger className="h-11 bg-white text-[15px] font-medium">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {videoStatusOptions.map(status => (
                    <SelectItem key={status.value} value={status.value}>
                      <span className="inline-flex items-center gap-2">
                        <span className={cn('h-2 w-2 rounded-full', status.dotClass)} aria-hidden />
                        {status.value}
                      </span>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          {/* Per-video Due Date */}
          <div className="md:col-span-2">
            <FieldLabel hint="(optional)">Video Due Date</FieldLabel>
            <input
              type="date"
              name="due_date"
              defaultValue={video.due_date || ''}
              className={cn(FIELD_INPUT_CLASS, 'mt-1.5 bg-white')}
              onChange={handleFieldChange}
            />
            <p className="mt-1 text-xs text-slate-500">
              Leave empty to use the project due date. Set this for classes that need videos
              delivered on a weekly or staggered schedule.
            </p>
          </div>

          {/* Video Editor */}
          <div className="md:col-span-2">
            <FieldLabel>Video Editor</FieldLabel>
            <SearchableSelect
              name="main_editor_id"
              value={editorId}
              onChange={val => {
                setEditorId(val);
                handleFieldChange();
              }}
              clearable
              placeholder="Unassigned"
              searchPlaceholder="Search team members…"
              triggerClassName="bg-white"
              className="mt-1.5"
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
            {divergesFromProject ? (
              <p className="mt-1 text-xs font-medium text-amber-800">
                Overrides the project&rsquo;s main editor ({nameOf(projectMainEditorId!)}). This
                video will be credited to {editorId ? nameOf(editorId) : 'nobody'} in analytics.
              </p>
            ) : (
              <p className="mt-1 text-xs text-slate-500">
                Matches the project&rsquo;s main editor. Change it only if someone else edited this
                particular video.
              </p>
            )}
          </div>

          {/* Language */}
          <div>
            <FieldLabel>Language</FieldLabel>
            <input type="hidden" name="language" value={language} />
            <div className="mt-1.5">
              <Select
                value={language}
                onValueChange={val => {
                  setLanguage(val);
                  handleFieldChange();
                }}
              >
                <SelectTrigger className="h-11 bg-white text-[15px] font-medium">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {languageOptions.map(lang => (
                    <SelectItem key={lang} value={lang}>
                      {lang}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          {/* Video Link */}
          <div>
            <FieldLabel required={requiresCompletionFields}>Video Link</FieldLabel>
            <input
              type="text"
              name="video_link"
              value={videoLink}
              placeholder="https://…"
              className={cn(
                FIELD_INPUT_CLASS,
                'mt-1.5 bg-white',
                missingLink && 'border-amber-400 focus:border-amber-500',
              )}
              onChange={e => {
                setVideoLink(e.target.value);
                handleFieldChange();
              }}
            />
          </div>

          {/* Duration */}
          <div>
            <FieldLabel required={requiresCompletionFields}>Duration</FieldLabel>
            <div className="mt-1.5 flex items-center gap-2">
              <div className="relative flex-1">
                <input
                  type="number"
                  min={0}
                  name="duration_minutes"
                  placeholder="0"
                  value={durationMinutes}
                  className={cn(
                    FIELD_INPUT_CLASS,
                    'bg-white pr-11',
                    missingDuration && 'border-amber-400 focus:border-amber-500',
                  )}
                  onChange={e => {
                    setDurationMinutes(e.target.value);
                    handleFieldChange();
                  }}
                />
                <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs font-medium text-slate-400">
                  min
                </span>
              </div>
              <div className="relative flex-1">
                <input
                  type="number"
                  min={0}
                  max={59}
                  name="duration_seconds"
                  placeholder="0"
                  value={durationSeconds}
                  className={cn(
                    FIELD_INPUT_CLASS,
                    'bg-white pr-11',
                    missingDuration && 'border-amber-400 focus:border-amber-500',
                  )}
                  onChange={e => {
                    setDurationSeconds(e.target.value);
                    handleFieldChange();
                  }}
                />
                <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs font-medium text-slate-400">
                  sec
                </span>
              </div>
            </div>
          </div>

          {/* Video Size */}
          <div>
            <FieldLabel>Video Size (MB)</FieldLabel>
            <input
              type="number"
              name="video_size_mb"
              step="0.01"
              placeholder="e.g. 50.5"
              defaultValue={video.video_size_mb || ''}
              className={cn(FIELD_INPUT_CLASS, 'mt-1.5 bg-white')}
              onChange={handleFieldChange}
            />
          </div>

          {/* Subtitles */}
          <div className="flex flex-wrap items-center gap-4 md:col-span-2">
            <label
              htmlFor={`eng-sub-${video.id}`}
              className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:border-slate-300"
            >
              <input
                type="checkbox"
                name="has_english_subtitle"
                id={`eng-sub-${video.id}`}
                defaultChecked={video.has_english_subtitle}
                className="h-4 w-4 rounded border-slate-300 accent-[var(--brand)]"
                onChange={handleFieldChange}
              />
              English Subtitles
            </label>
            <label
              htmlFor={`ind-sub-${video.id}`}
              className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:border-slate-300"
            >
              <input
                type="checkbox"
                name="has_indonesian_subtitle"
                id={`ind-sub-${video.id}`}
                defaultChecked={video.has_indonesian_subtitle}
                className="h-4 w-4 rounded border-slate-300 accent-[var(--brand)]"
                onChange={handleFieldChange}
              />
              Indonesian Subtitles
            </label>
          </div>

          {/* Video Notes */}
          <div className="md:col-span-2">
            <FieldLabel>Video Notes</FieldLabel>
            <textarea
              name="notes"
              defaultValue={video.notes || ''}
              className={cn(FIELD_INPUT_CLASS, 'mt-1.5 resize-y bg-white')}
              rows={3}
              placeholder="Add video notes…"
              onChange={handleFieldChange}
            />
          </div>
        </div>

        {(missingLink || missingDuration) && (
          <div className="flex items-center gap-2 rounded-lg border border-amber-300 bg-amber-50 px-3.5 py-2.5 text-xs font-medium text-amber-900">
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

        <div className="flex justify-end gap-2.5 border-t border-[var(--brand-border)] pt-4">
          <button
            type="button"
            onClick={handleCancelClick}
            className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 transition-colors hover:bg-slate-50"
          >
            Cancel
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
        isOpen={showConfirm}
        onClose={() => setShowConfirm(false)}
        onConfirm={onCancel}
        title="Unsaved Changes"
        description="You have unsaved changes. Discard?"
        variant="warning"
        confirmText="Discard"
      />

      <ConfirmationModal
        isOpen={showEditorConfirm}
        onClose={() => setShowEditorConfirm(false)}
        onConfirm={() => {
          // showEditorConfirm is still true here, so the onSubmit guard lets it through.
          formRef.current?.requestSubmit();
        }}
        title="Change who is credited for this video?"
        variant="warning"
        confirmText="Save change"
        description={
          <>
            <p>
              Editing credit in analytics comes from each video individually, so this changes the
              Editor Scorecard, runtime totals and on-time figures for both people.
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
            {!editorId && (
              <p className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-amber-900">
                With no editor set, this video is credited to nobody at all and drops out of every
                per-editor metric.
              </p>
            )}
          </>
        }
      />
    </>
  );
}
