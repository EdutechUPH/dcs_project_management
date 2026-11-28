-- ============================================================================
-- Video Feedback Attribution & Internal ID Review Support
-- Idempotent migration: safe to run multiple times in Supabase SQL Editor.
-- ============================================================================

-- 1. Attribute every log entry in `video_feedback_log` to who wrote it and
--    whether it is internal (team-only, e.g. Instructional Designer QC) or
--    external (visible on the public `/feedback/[slug]` portal).
ALTER TABLE public.video_feedback_log
  ADD COLUMN IF NOT EXISTS author_type TEXT,
  ADD COLUMN IF NOT EXISTS author_name TEXT,
  ADD COLUMN IF NOT EXISTS author_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS visibility TEXT NOT NULL DEFAULT 'external';

-- Constrain allowed values safely (idempotent check)
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'video_feedback_log_author_type_check'
  ) THEN
    ALTER TABLE public.video_feedback_log
      ADD CONSTRAINT video_feedback_log_author_type_check
      CHECK (author_type IS NULL OR author_type IN ('lecturer', 'id', 'editor', 'admin'));
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'video_feedback_log_visibility_check'
  ) THEN
    ALTER TABLE public.video_feedback_log
      ADD CONSTRAINT video_feedback_log_visibility_check
      CHECK (visibility IN ('external', 'internal'));
  END IF;
END $$;

-- Backfill legacy log entries conservatively (everything prior to this migration
-- came from the external lecturer review flow or editor resubmissions).
UPDATE public.video_feedback_log
SET author_type = CASE
  WHEN status_context = 'Ready for Review' THEN 'editor'
  ELSE 'lecturer'
END
WHERE author_type IS NULL;

-- 2. Track who wrote the currently active `videos.revision_notes` banner so
--    editors see purple ID Feedback vs amber Lecturer/Requester Feedback, and
--    so internal ID notes are NEVER displayed on the public `/feedback/[slug]` page.
ALTER TABLE public.videos
  ADD COLUMN IF NOT EXISTS revision_source TEXT,
  ADD COLUMN IF NOT EXISTS revision_author_name TEXT;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'videos_revision_source_check'
  ) THEN
    ALTER TABLE public.videos
      ADD CONSTRAINT videos_revision_source_check
      CHECK (revision_source IS NULL OR revision_source IN ('lecturer', 'id', 'admin'));
  END IF;
END $$;

UPDATE public.videos
SET revision_source = 'lecturer'
WHERE revision_notes IS NOT NULL
  AND revision_source IS NULL;

-- Helpful index for fast per-video timeline lookups and Analytics rework queries
CREATE INDEX IF NOT EXISTS idx_video_feedback_log_video_visibility
  ON public.video_feedback_log (video_id, visibility, created_at DESC);
