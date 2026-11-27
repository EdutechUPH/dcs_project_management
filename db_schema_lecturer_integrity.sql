-- db_schema_lecturer_integrity.sql
--
-- Cleans whitespace/invisible-character noise across lecturers, faculties, and prodi,
-- removes the 2 confirmed 0-project duplicate lecturer rows safely, and adds
-- case-insensitive unique indexes so future duplicate emails or master-data names
-- cannot slip past any code path.
--
-- Safe & idempotent: guarded with NOT EXISTS on projects so no project is ever orphaned.

BEGIN;

-- 1. Strip zero-width spaces (\u200B-\u200D, \uFEFF), non-breaking spaces (\u00A0),
--    collapse repeated whitespace, and trim names across lecturers, faculties, and prodi.
UPDATE public.lecturers
SET name = btrim(regexp_replace(
  replace(regexp_replace(name, E'[\u200B-\u200D\uFEFF\u00AD]', '', 'g'), E'\u00A0', ' '),
  '\s+', ' ', 'g'
))
WHERE name IS NOT NULL;

UPDATE public.faculties
SET name = btrim(regexp_replace(
  replace(regexp_replace(name, E'[\u200B-\u200D\uFEFF\u00AD]', '', 'g'), E'\u00A0', ' '),
  '\s+', ' ', 'g'
))
WHERE name IS NOT NULL;

UPDATE public.prodi
SET name = btrim(regexp_replace(
  replace(regexp_replace(name, E'[\u200B-\u200D\uFEFF\u00AD]', '', 'g'), E'\u00A0', ' '),
  '\s+', ' ', 'g'
))
WHERE name IS NOT NULL;

-- 2. Normalize blank lecturer emails ('') to NULL and lowercase/trim populated emails.
UPDATE public.lecturers
SET email = CASE
  WHEN email IS NULL OR btrim(regexp_replace(email, E'[\u200B-\u200D\uFEFF\u00AD\u00A0]', '', 'g')) = ''
    THEN NULL
  ELSE lower(btrim(regexp_replace(email, E'[\u200B-\u200D\uFEFF\u00AD\u00A0]', '', 'g')))
END;

-- 3. Safely remove the 2 confirmed 0-project duplicate lecturer records:
--    - #58: duplicate Dr. Yusak Novanto, M.Psi. (no email, no faculty; canonical is #59)
--    - #57: duplicate Kenan Sadhu (gmail, no faculty; canonical is #18)
--    Explicitly guarded by NOT EXISTS on projects so no project can ever be affected.
DELETE FROM public.lecturers l
WHERE l.id IN (57, 58)
  AND NOT EXISTS (
    SELECT 1 FROM public.projects p WHERE p.lecturer_id = l.id
  );

-- 4. Database-level case-insensitive unique guardrails
CREATE UNIQUE INDEX IF NOT EXISTS idx_lecturers_email_unique
  ON public.lecturers (lower(btrim(email)))
  WHERE email IS NOT NULL AND btrim(email) <> '';

CREATE UNIQUE INDEX IF NOT EXISTS idx_faculties_name_unique
  ON public.faculties (lower(btrim(name)));

CREATE UNIQUE INDEX IF NOT EXISTS idx_prodi_faculty_name_unique
  ON public.prodi (faculty_id, lower(btrim(name)));

COMMIT;

-- Verification queries
SELECT id, name, email,
  (SELECT count(*) FROM public.projects p WHERE p.lecturer_id = l.id) AS projects
FROM public.lecturers l
ORDER BY lower(name), id;
