-- ============================================================================
-- Update Graphic Design subcategories to Christian's updated list
-- Safe & idempotent: run in Supabase SQL Editor.
-- ============================================================================

-- Remove old starter items not in the updated list (verified 0 projects currently reference them)
DELETE FROM public.design_types
WHERE name IN (
  'Poster',
  'Flyer',
  'Social Media Post',
  'Thumbnail',
  'Banner / Backdrop',
  'Presentation Slides'
);

-- Insert updated subcategories (keeping Certificate, Infographic, Newsletter intact)
INSERT INTO public.design_types (name) VALUES
  ('Presentation Template'),
  ('e-Book / e-Module'),
  ('Flyer / Poster'),
  ('Infographic'),
  ('Website'),
  ('Newsletter'),
  ('Certificate'),
  ('Course Card'),
  ('Other Graphic Design')
ON CONFLICT (name) DO NOTHING;

-- Verify final list
SELECT id, name FROM public.design_types ORDER BY name;
