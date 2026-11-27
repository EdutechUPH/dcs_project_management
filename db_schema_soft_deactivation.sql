-- db_schema_soft_deactivation.sql
--
-- Adds forward-only soft deactivation (`is_active`) to `profiles` (for departed/moved
-- team members) and `lecturers` (for retired/former lecturers).
--
-- Why soft deactivation instead of DELETE:
--   - `videos.main_editor_id`, `project_assignments.profile_id`, and `projects.lecturer_id`
--     all enforce `ON DELETE NO ACTION` to protect historical KPIs and project records.
--   - Setting `is_active = FALSE` immediately blocks login (`middleware.ts`), clears any
--     `default_project_role`, and hides the person from future project pickers — while
--     preserving 100% of past projects, videos, feedback, Analytics, and Term Reports.
--
-- Safe & idempotent: additive columns with DEFAULT TRUE; existing rows stay active.

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS is_active BOOLEAN NOT NULL DEFAULT TRUE;

ALTER TABLE public.lecturers
  ADD COLUMN IF NOT EXISTS is_active BOOLEAN NOT NULL DEFAULT TRUE;

CREATE INDEX IF NOT EXISTS idx_profiles_is_active ON public.profiles (is_active);
CREATE INDEX IF NOT EXISTS idx_lecturers_is_active ON public.lecturers (is_active);

-- Verification query
SELECT
  (SELECT count(*) FROM public.profiles WHERE is_active = TRUE) AS active_staff,
  (SELECT count(*) FROM public.lecturers WHERE is_active = TRUE) AS active_lecturers;
