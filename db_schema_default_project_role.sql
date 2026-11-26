-- Adds an optional `default_project_role` specialty column to `profiles`.
--
-- Used on `/projects/new` to automatically suggest a team member when:
--   1) A matching service is selected (e.g. Graphic Design -> Graphic Designer;
--      Taping / Audio Editing -> Sound Engineer; Live Streaming -> Live Stream Operator;
--      Event Documentation -> Documenter / Photographer), AND
--   2) EXACTLY ONE staff member holds that default_project_role.
--      If 0 or 2+ staff members share a specialty, there is no single default and
--      nobody is auto-assigned (same as video editors).
--
-- Safe & idempotent: additive nullable column only; never drops or alters existing data.

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS default_project_role public.project_assignment_role NULL;

-- Seed current CTL sole specialists (only when still NULL so future Admin edits are preserved)
UPDATE public.profiles
SET default_project_role = 'Graphic Designer'
WHERE lower(email) = 'christian.hartono@uph.edu'
  AND default_project_role IS NULL;

UPDATE public.profiles
SET default_project_role = 'Sound Engineer'
WHERE lower(email) = 'entrata.kristyo@uph.edu'
  AND default_project_role IS NULL;

-- Verification query
SELECT full_name, email, role, default_project_role
FROM public.profiles
ORDER BY full_name;
