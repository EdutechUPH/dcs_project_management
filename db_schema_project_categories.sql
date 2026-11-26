-- =============================================================================
-- Project Categories, Work Scope & Additional Assignment Roles
-- =============================================================================
-- Idempotent and strictly additive — safe to run multiple times in the Supabase
-- SQL Editor. Preserves 100% of existing projects, videos, assignments,
-- feedback submissions, and historical KPI metrics.
--
-- What this adds:
--   1. `projects.project_category` (TEXT, default 'Course Video')
--      Distinguishes Course Video, Video Chapel, Podcast, Workshop,
--      Event Documentation, and Graphic Design.
--   2. `projects.work_scope` (TEXT[], default ARRAY['Taping', 'Video Editing'])
--      Multi-select services performed on the project (Taping, Video Editing,
--      Audio Editing, Animation, Translation, Live Streaming,
--      Event Documentation, Graphic Design).
--   3. `projects.requester_name` (TEXT, nullable)
--      Optional requester / host / unit name for non-course projects where no
--      lecturer or study program applies (e.g. Campus Ministry, Student Affairs).
--   4. New enum values on `project_assignment_role`:
--      'Graphic Designer', 'Live Stream Operator', 'Documenter / Photographer'.
--
-- Existing `projects.project_type`, `projects.taping_date`, and all `videos`
-- rows remain completely untouched.
-- =============================================================================

-- 1. Add new columns to public.projects (additive only)
ALTER TABLE public.projects
  ADD COLUMN IF NOT EXISTS project_category TEXT NOT NULL DEFAULT 'Course Video',
  ADD COLUMN IF NOT EXISTS work_scope TEXT[] NOT NULL DEFAULT ARRAY['Taping', 'Video Editing']::TEXT[],
  ADD COLUMN IF NOT EXISTS requester_name TEXT;

COMMENT ON COLUMN public.projects.project_category IS
  'High-level work category (Course Video, Video Chapel, Podcast, Workshop, Event Documentation, Graphic Design).';

COMMENT ON COLUMN public.projects.work_scope IS
  'Services performed by the team on this project (e.g. Taping, Video Editing, Animation, Translation, Live Streaming, Event Documentation, Graphic Design).';

COMMENT ON COLUMN public.projects.requester_name IS
  'Optional requester, host, or unit name for non-course projects when no lecturer applies.';

-- 2. Align work_scope for any historical rows whose project_type was Animation or Translation
UPDATE public.projects
SET work_scope = ARRAY['Animation']::TEXT[]
WHERE project_type = 'Animation'
  AND work_scope = ARRAY['Taping', 'Video Editing']::TEXT[];

UPDATE public.projects
SET work_scope = ARRAY['Translation']::TEXT[]
WHERE project_type = 'Translation'
  AND work_scope = ARRAY['Taping', 'Video Editing']::TEXT[];

-- 3. Indexes for fast filtering on Dashboard & Analytics
CREATE INDEX IF NOT EXISTS idx_projects_category
  ON public.projects (project_category);

CREATE INDEX IF NOT EXISTS idx_projects_work_scope
  ON public.projects USING GIN (work_scope);

-- 4. Add new project assignment roles (must run outside a multi-statement BEGIN/COMMIT block)
ALTER TYPE public.project_assignment_role ADD VALUE IF NOT EXISTS 'Graphic Designer';
ALTER TYPE public.project_assignment_role ADD VALUE IF NOT EXISTS 'Live Stream Operator';
ALTER TYPE public.project_assignment_role ADD VALUE IF NOT EXISTS 'Documenter / Photographer';

-- 5. Verification (read-only)
SELECT project_category, work_scope, COUNT(*) AS project_count
FROM public.projects
GROUP BY project_category, work_scope
ORDER BY project_count DESC;

SELECT e.enumlabel AS project_assignment_role
FROM pg_type t
JOIN pg_enum e ON t.oid = e.enumtypid
JOIN pg_namespace n ON n.oid = t.typnamespace
WHERE n.nspname = 'public' AND t.typname = 'project_assignment_role'
ORDER BY e.enumsortorder;
