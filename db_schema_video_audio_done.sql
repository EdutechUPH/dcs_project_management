-- db_schema_video_audio_done.sql
--
-- Moves audio editing out of the sequential video status flow into a parallel
-- per-video track (`audio_done` + `audio_done_at`) for the Sound Engineer:
--   1. Adds `videos.audio_done` (BOOLEAN NOT NULL DEFAULT FALSE) & `audio_done_at` (TIMESTAMPTZ).
--   2. Backfills `audio_done = TRUE` for all videos already in 'Review' or 'Done'.
--   3. Auto-sets `audio_done = TRUE` whenever a video moves to 'Review' or 'Done'
--      (handles self-edited audio and prevents finished videos lingering in Sound Engineer's queue).
--   4. Updates `stamp_video_delivered_at()` so non-course videos (Video Chapel, Social Media)
--      that skip 'Review' and go straight to 'Done' also get `delivered_at` stamped once.
--
-- Safe to run repeatedly (idempotent).

ALTER TABLE public.videos
  ADD COLUMN IF NOT EXISTS audio_done BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS audio_done_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS is_ai_video BOOLEAN NOT NULL DEFAULT FALSE;

CREATE INDEX IF NOT EXISTS idx_videos_audio_done
  ON public.videos (project_id, audio_done)
  WHERE audio_done = FALSE AND is_ai_video = FALSE;

-- Backfill: any video already handed to a lecturer ('Review') or approved ('Done')
-- has its audio finished.
UPDATE public.videos
SET
  audio_done = TRUE,
  audio_done_at = COALESCE(audio_done_at, delivered_at, completed_at)
WHERE status IN ('Review', 'Done')
  AND audio_done = FALSE;

-- Trigger 1: Auto-mark audio_done when a video enters Review or Done, and stamp audio_done_at
CREATE OR REPLACE FUNCTION public.sync_video_audio_done()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  -- Auto-complete audio when video reaches Review or Done
  IF NEW.status IN ('Review', 'Done') AND NEW.audio_done IS DISTINCT FROM TRUE THEN
    NEW.audio_done := TRUE;
  END IF;

  -- Stamp audio_done_at the first time audio_done flips to TRUE
  IF NEW.audio_done = TRUE AND NEW.audio_done_at IS NULL THEN
    NEW.audio_done_at := NOW();
  ELSIF NEW.audio_done = FALSE THEN
    NEW.audio_done_at := NULL;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_sync_video_audio_done ON public.videos;

CREATE TRIGGER trg_sync_video_audio_done
  BEFORE INSERT OR UPDATE OF status, audio_done ON public.videos
  FOR EACH ROW
  EXECUTE FUNCTION public.sync_video_audio_done();

-- Trigger 2: Keep first-hand-off delivered_at rule intact (never overwritten on revisions),
-- AND also stamp delivered_at when a video jumps straight to 'Done' (e.g. Video Chapel / Social Media).
CREATE OR REPLACE FUNCTION public.stamp_video_delivered_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  IF NEW.delivered_at IS NULL AND NEW.status IN ('Review', 'Done') THEN
    IF TG_OP = 'INSERT' OR OLD.status IS DISTINCT FROM NEW.status THEN
      NEW.delivered_at := NOW();
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_stamp_video_delivered_at ON public.videos;

CREATE TRIGGER trg_stamp_video_delivered_at
  BEFORE INSERT OR UPDATE OF status ON public.videos
  FOR EACH ROW
  EXECUTE FUNCTION public.stamp_video_delivered_at();
