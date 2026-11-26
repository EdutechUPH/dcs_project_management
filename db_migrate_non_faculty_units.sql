-- db_migrate_non_faculty_units.sql
--
-- Migrates projects currently filed under placeholder non-faculty entries
-- (`Center for Teaching and Learning / CTL Needs` and `UPH - Others / Others`)
-- onto the standardized `university_units` / `projects.requester_name` model,
-- then removes `Center for Teaching and Learning` (faculty #19) and `CTL Needs`
-- (prodi #62) while keeping `UPH - Others` (faculty #27 / prodi #61) intact.
--
-- Prerequisite: Run `db_schema_project_categories.sql` and `db_schema_university_units.sql` first.
-- Safe & idempotent: re-running this script produces the exact same end state.

BEGIN;

-- 1. Migrate Project #74 (Video Profile Registrar Office) -> Registrar Office unit
--    Keeps project_category = 'Course Video', videos, assignments, and feedback untouched.
UPDATE public.projects
SET
  requester_name = 'Registrar Office',
  faculty_id = NULL,
  prodi_id = NULL,
  lecturer_id = NULL
WHERE id = 74
  AND (faculty_id = 27 OR prodi_id = 61);

-- 2. Migrate Project #77 (Produksi Konten Kreatif) -> Center for Teaching & Learning (CTL) unit
--    Keeps project_category = 'Course Video', lecturer (Azalia Gerungan #63), videos, and assignments untouched.
UPDATE public.projects
SET
  requester_name = 'Center for Teaching & Learning (CTL)',
  faculty_id = NULL,
  prodi_id = NULL
WHERE id = 77
  AND (faculty_id = 19 OR prodi_id = 62);

-- 3. Remove `Center for Teaching and Learning` (faculty #19) & `CTL Needs` (prodi #62)
--    ONLY after confirming no remaining projects reference them.
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.projects WHERE prodi_id = 62) THEN
    DELETE FROM public.prodi WHERE id = 62 AND name = 'CTL Needs';
  END IF;

  IF NOT EXISTS (SELECT 1 FROM public.projects WHERE faculty_id = 19) THEN
    DELETE FROM public.lecturer_faculty_join WHERE faculty_id = 19;
    DELETE FROM public.faculties WHERE id = 19 AND name = 'Center for Teaching and Learning';
  END IF;
END $$;

-- Note: `UPH - Others` (faculty #27) and `Others` (prodi #61) are intentionally kept.

COMMIT;

-- Verification queries
SELECT id, course_name, project_category, requester_name, faculty_id, prodi_id, lecturer_id
FROM public.projects
WHERE id IN (74, 77)
ORDER BY id;

SELECT id, name, short_name FROM public.faculties ORDER BY name;
