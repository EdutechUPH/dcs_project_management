-- db_schema_video_completed_at.sql
--
-- Adds `videos.completed_at` so Analytics and Reports can reliably credit multi-year
-- carry-over videos in the Activity Period (date range / academic year) they were
-- delivered or approved — even when an editor marks a video 'Done' directly in the
-- edit form without going through the lecturer approval log.
--
-- Safe to run repeatedly (idempotent). Never fabricates timestamps for undated legacy rows.

ALTER TABLE public.videos
  ADD COLUMN IF NOT EXISTS completed_at TIMESTAMPTZ;

CREATE INDEX IF NOT EXISTS idx_videos_completed_at
  ON public.videos (completed_at)
  WHERE completed_at IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_videos_delivered_at
  ON public.videos (delivered_at)
  WHERE delivered_at IS NOT NULL;

CREATE OR REPLACE FUNCTION public.stamp_video_completed_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF NEW.status = 'Done' AND NEW.completed_at IS NULL THEN
      NEW.completed_at := NOW();
    END IF;
  ELSIF TG_OP = 'UPDATE' THEN
    IF NEW.status = 'Done' AND OLD.status IS DISTINCT FROM 'Done' AND NEW.completed_at IS NULL THEN
      NEW.completed_at := NOW();
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_stamp_video_completed_at ON public.videos;

CREATE TRIGGER trg_stamp_video_completed_at
  BEFORE INSERT OR UPDATE OF status ON public.videos
  FOR EACH ROW
  EXECUTE FUNCTION public.stamp_video_completed_at();

-- Backfill from recorded lecturer/team approvals in video_feedback_log.
-- Videos marked Done before approval logging existed remain NULL (never guessed).
UPDATE public.videos v
SET completed_at = latest.approved_at
FROM (
  SELECT video_id, MAX(created_at) AS approved_at
  FROM public.video_feedback_log
  WHERE status_context = 'Approved'
  GROUP BY video_id
) latest
WHERE v.id = latest.video_id
  AND v.status = 'Done'
  AND v.completed_at IS NULL;
