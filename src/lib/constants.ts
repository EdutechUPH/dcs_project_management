// src/lib/constants.ts

export const PROJECT_ROLES = [
  'Instructional Designer',
  'Main Editor / Videographer', // <-- Matches enum in Supabase
  'Assistant Editor',
  'Assistant Videographer',
  'Sound Engineer',
  'Graphic Designer',
  'Live Stream Operator',
  'Documenter / Photographer',
  'Presenter / Trainer',
  'Copywriter',
] as const;

export type ProjectRole = (typeof PROJECT_ROLES)[number];

// Store the main editor role in a constant for easy reference
export const MAIN_EDITOR_ROLE = 'Main Editor / Videographer';
