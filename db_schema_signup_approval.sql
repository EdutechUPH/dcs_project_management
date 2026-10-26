-- db_schema_signup_approval.sql
--
-- New accounts must wait for an Admin to grant a role (ARCHITECTURE.md §5).
--
-- The bug (found October 2026): the auth.users → profiles trigger created every new
-- profile with role = 'Digital Content Specialist'. The middleware only sends a user to
-- /pending-approval when role IS NULL, so a self-registered account went straight into
-- the app with no approval at all.
--
-- The trigger that creates the profile lives in Supabase, not in this repo, so this
-- migration does not depend on its contents. It enforces the invariant at the table:
--
--     A profile is never BORN with a role. A role is only ever granted by an UPDATE
--     (approveUser / updateUserRole on /admin/users).
--
-- The application never INSERTs into profiles — rows come only from the auth trigger —
-- so forcing role to NULL on insert affects nothing else. Existing rows are untouched.
--
-- Idempotent. Run in the Supabase SQL Editor.

-- 1. No default role, and NULL must be allowed (NULL = "awaiting approval").
ALTER TABLE public.profiles ALTER COLUMN role DROP DEFAULT;
ALTER TABLE public.profiles ALTER COLUMN role DROP NOT NULL;

-- 2. Belt and braces: even if the auth trigger names a role explicitly, discard it.
CREATE OR REPLACE FUNCTION public.profiles_insert_without_role()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.role := NULL;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_profiles_insert_without_role ON public.profiles;
CREATE TRIGGER trg_profiles_insert_without_role
  BEFORE INSERT ON public.profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.profiles_insert_without_role();

-- 3. Verification (read-only). Should list the new trigger alongside the auth one.
SELECT event_object_schema, event_object_table, trigger_name, action_timing, event_manipulation
FROM information_schema.triggers
WHERE (event_object_schema = 'public' AND event_object_table = 'profiles')
   OR (event_object_schema = 'auth'   AND event_object_table = 'users');
