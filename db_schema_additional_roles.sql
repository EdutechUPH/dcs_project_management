-- =============================================================================
-- Additional Project Assignment Roles: Presenter / Trainer & Copywriter
-- =============================================================================
-- Idempotent and strictly additive — safe to run multiple times in the Supabase
-- SQL Editor. Must run outside a multi-statement BEGIN/COMMIT transaction block.
--
-- What this adds to `public.project_assignment_role`:
--   - 'Presenter / Trainer'  (workshops, seminars, training sessions)
--   - 'Copywriter'           (social media captions, campaign & promo copy)
-- =============================================================================

ALTER TYPE public.project_assignment_role ADD VALUE IF NOT EXISTS 'Presenter / Trainer';
ALTER TYPE public.project_assignment_role ADD VALUE IF NOT EXISTS 'Copywriter';

-- Verification (read-only)
SELECT e.enumlabel AS project_assignment_role
FROM pg_type t
JOIN pg_enum e ON t.oid = e.enumtypid
JOIN pg_namespace n ON n.oid = t.typnamespace
WHERE n.nspname = 'public' AND t.typname = 'project_assignment_role'
ORDER BY e.enumsortorder;
