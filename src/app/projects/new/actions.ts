// src/app/projects/new/actions.ts
'use server';

import { createClient } from '@/lib/supabase/server';
import { revalidatePath } from 'next/cache';
import { type DesignSpecs, type LecturerOption } from '@/lib/types';
import { MAIN_EDITOR_ROLE } from '@/lib/constants';
import {
  deriveLegacyProjectType,
  getCategoryConfig,
  normalizeCategory,
} from '@/lib/project-categories';

type FormState = {
  message: string;
  success?: boolean;
};

function toNullableId(raw: FormDataEntryValue | null): number | null {
  if (raw == null) return null;
  const trimmed = String(raw).trim();
  if (!trimmed) return null;
  const num = Number(trimmed);
  return Number.isFinite(num) && num > 0 ? num : null;
}

export async function createProject(prevState: FormState, formData: FormData): Promise<FormState> {
  const supabase = await createClient();

  const course_name = (formData.get('course_name') as string | null)?.trim() ?? '';
  const project_category = normalizeCategory(formData.get('project_category') as string | null);
  const categoryCfg = getCategoryConfig(project_category);

  const rawServices = formData
    .getAll('work_scope')
    .map(v => String(v).trim())
    .filter(Boolean);
  const work_scope = rawServices.length > 0 ? rawServices : [...categoryCfg.defaultServices];

  if (work_scope.length === 0) {
    return { message: 'Please select at least one service.' };
  }

  const term_id = toNullableId(formData.get('term_id'));
  const faculty_id = toNullableId(formData.get('faculty_id'));
  const prodi_id = toNullableId(formData.get('prodi_id'));
  const lecturer_id = toNullableId(formData.get('lecturer_id'));
  const requester_name = (formData.get('requester_name') as string | null)?.trim() || null;
  const rawTapingDate = (formData.get('taping_date') as string | null)?.trim() || null;

  if (!course_name || !term_id) {
    return { message: 'Please fill in the title and academic term.' };
  }

  if (categoryCfg.requireAcademicUnit && (!faculty_id || !prodi_id || !lecturer_id)) {
    return { message: 'Please select a faculty, study program, and lecturer.' };
  }

  if (!categoryCfg.requireAcademicUnit && !faculty_id && !requester_name) {
    return { message: 'Please select a university unit or academic faculty.' };
  }

  const rawDesignTypes = formData
    .getAll('design_types')
    .map(v => String(v).trim())
    .filter(Boolean);
  const design_types = rawDesignTypes.length > 0 ? rawDesignTypes : null;

  const rawDesignMedium = ((formData.get('design_output_medium') as string | null) ?? '').trim();
  const rawDesignDimensions = ((formData.get('design_dimensions') as string | null) ?? '').trim();
  const rawDesignCount = ((formData.get('design_deliverable_count') as string | null) ?? '').trim();
  const rawDesignChannel = ((formData.get('design_target_channel') as string | null) ?? '').trim();
  const rawDesignRefUrl = ((formData.get('design_reference_url') as string | null) ?? '').trim();
  const rawDesignCopy = ((formData.get('design_copy_notes') as string | null) ?? '').trim();

  const parsedDesignCount = rawDesignCount ? Number(rawDesignCount) : null;
  const designSpecsCandidate: DesignSpecs = {
    ...(rawDesignMedium
      ? { output_medium: rawDesignMedium as DesignSpecs['output_medium'] }
      : {}),
    ...(rawDesignDimensions ? { dimensions: rawDesignDimensions } : {}),
    ...(parsedDesignCount != null && Number.isFinite(parsedDesignCount) && parsedDesignCount > 0
      ? { deliverable_count: parsedDesignCount }
      : {}),
    ...(rawDesignChannel ? { target_channel: rawDesignChannel } : {}),
    ...(rawDesignRefUrl ? { reference_url: rawDesignRefUrl } : {}),
    ...(rawDesignCopy ? { copy_notes: rawDesignCopy } : {}),
  };
  const design_specs = Object.keys(designSpecsCandidate).length > 0 ? designSpecsCandidate : null;

  const baseProjectData = {
    course_name,
    term_id,
    faculty_id,
    prodi_id,
    lecturer_id,
    project_category,
    work_scope,
    requester_name,
    taping_date: rawTapingDate ? new Date(`${rawTapingDate}T00:00:00`).toISOString() : null,
    // Keep legacy project_type populated for backwards compatibility with older consumers.
    project_type: deriveLegacyProjectType(project_category, work_scope),
    notes: (formData.get('notes') as string | null) || null,
    due_date: (formData.get('due_date') as string | null) || null,
    project_folder_url: (formData.get('project_folder_url') as string | null) || null,
  };

  let { data: newProject, error: projectError } = await supabase
    .from('projects')
    .insert({ ...baseProjectData, design_types, design_specs })
    .select('id')
    .single();

  // Graceful fallback if `db_schema_design_types.sql` hasn't been applied yet (code 42703)
  if (projectError?.code === '42703') {
    const retry = await supabase
      .from('projects')
      .insert(baseProjectData)
      .select('id')
      .single();
    newProject = retry.data;
    projectError = retry.error;
  }

  if (projectError || !newProject) {
    console.error('Error creating project:', projectError);
    return { message: 'Database Error: Failed to create project. Check terminal for details.' };
  }

  // Assignments are parsed BEFORE the videos are built, because the main editor has to be
  // stamped onto each video at insert time (AI_README §8).
  const assignmentCount = Number(formData.get('assignment_count') || '0');
  const assignmentsToInsert: { project_id: number; profile_id: string; role: string }[] = [];
  for (let i = 0; i < assignmentCount; i++) {
    const profileId = formData.get(`assignment_${i}_profile_id`) as string;
    const role = formData.get(`assignment_${i}_role`) as string;
    if (profileId && role) {
      assignmentsToInsert.push({ project_id: newProject.id, profile_id: profileId, role });
    }
  }

  // First main editor wins, matching addVideoToProject's .limit(1).
  const mainEditorId =
    assignmentsToInsert.find(a => a.role === MAIN_EDITOR_ROLE)?.profile_id ?? null;

  const videoCount = Number(formData.get('video_count') || '0');
  const videosToInsert = [];
  for (let i = 0; i < videoCount; i++) {
    const title = (formData.get(`video_title_${i}`) as string | null)?.trim();
    if (title) {
      videosToInsert.push({
        project_id: newProject.id,
        title,
        status: 'Requested',
        main_editor_id: mainEditorId,
        position: i,
      });
    }
  }

  if (videosToInsert.length > 0) {
    const { error: videoError } = await supabase.from('videos').insert(videosToInsert);
    if (videoError) {
      console.error('Error creating videos:', videoError);
      return { message: 'Database Error: Failed to create videos. Check terminal for details.' };
    }
  }

  // Create initial team assignments if provided
  if (assignmentsToInsert.length > 0) {
    const { error: assignError } = await supabase
      .from('project_assignments')
      .insert(assignmentsToInsert);
    if (assignError) {
      console.error('Error creating assignments:', assignError);
    }
  }

  revalidatePath('/');
  revalidatePath(`/projects/${newProject.id}`);

  return { message: 'Project created successfully!', success: true };
}

export async function getLecturersByFaculty(facultyId: number): Promise<LecturerOption[]> {
  const supabase = await createClient();
  if (!facultyId) return [];

  const { data, error } = await supabase
    .from('lecturer_faculty_join')
    .select('lecturers(id, name, email)')
    .eq('faculty_id', facultyId);

  if (error) {
    console.error('Error fetching lecturers:', error);
    return [];
  }

  const lecturers =
    (data as unknown as { lecturers: LecturerOption | null }[] | null)
      ?.map(item => item.lecturers)
      .filter((lecturer): lecturer is LecturerOption => Boolean(lecturer)) ?? [];

  return lecturers;
}
