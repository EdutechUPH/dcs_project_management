// src/app/projects/[id]/actions.ts
'use server';

import { createClient } from '@/lib/supabase/server';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { MAIN_EDITOR_ROLE } from '@/lib/constants';
import { type CategorySpecs, type DesignSpecs } from '@/lib/types';
import {
  deriveLegacyProjectType,
  getCategoryConfig,
  isProjectAiOnly,
  normalizeCategory,
} from '@/lib/project-categories';

function toNullableId(raw: FormDataEntryValue | null): number | null {
  if (raw == null) return null;
  const trimmed = String(raw).trim();
  if (!trimmed) return null;
  const num = Number(trimmed);
  return Number.isFinite(num) && num > 0 ? num : null;
}

// Define a specific type for our form state
type FormState = {
  message?: string | null;
  error?: string | null;
};

/**
 * Updates the main details of a project (course name, category, services, lecturer, etc.).
 */
export async function updateProjectDetails(projectId: number, formData: FormData) {
  const supabase = await createClient();
  const project_category = normalizeCategory(formData.get('project_category') as string | null);
  const categoryCfg = getCategoryConfig(project_category);
  const rawServices = formData
    .getAll('work_scope')
    .map(v => String(v).trim())
    .filter(Boolean);
  const work_scope = rawServices.length > 0 ? rawServices : [...categoryCfg.defaultServices];
  if (work_scope.length === 0) {
    return { error: 'Please select at least one service.' };
  }
  const rawTapingDate = (formData.get('taping_date') as string | null)?.trim() || null;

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

  const course_name = ((formData.get('course_name') as string | null) ?? '').trim();
  const term_id = toNullableId(formData.get('term_id'));
  const faculty_id = toNullableId(formData.get('faculty_id'));
  const prodi_id = toNullableId(formData.get('prodi_id'));
  const lecturer_id = toNullableId(formData.get('lecturer_id'));

  const requester_name = ((formData.get('requester_name') as string | null) ?? '').trim() || null;

  if (!course_name || !term_id) {
    return { error: 'Please fill in the project title and academic term.' };
  }
  if (categoryCfg.requireAcademicUnit && (!faculty_id || !prodi_id || !lecturer_id)) {
    return { error: 'Please select a faculty, study program, and lecturer for this category.' };
  }
  if (!categoryCfg.requireAcademicUnit && !faculty_id && !requester_name) {
    return { error: 'Please select a university unit or academic faculty.' };
  }

  const baseProjectData = {
    course_name,
    project_category,
    work_scope,
    project_type: deriveLegacyProjectType(project_category, work_scope),
    requester_name,
    taping_date: rawTapingDate ? new Date(`${rawTapingDate}T00:00:00`).toISOString() : null,
    term_id,
    faculty_id,
    prodi_id,
    lecturer_id,
    notes: ((formData.get('notes') as string | null) ?? '').trim() || null,
    due_date: (formData.get('due_date') as string | null) || null,
    project_folder_url: ((formData.get('project_folder_url') as string | null) ?? '').trim() || null,
  };

  const hasDesignFields = formData.has('design_fields_present');
  const hasCategorySpecs = formData.has('category_specs_present');

  let category_specs: CategorySpecs | null = null;
  if (hasCategorySpecs) {
    const pick = (k: string) => ((formData.get(k) as string | null) ?? '').trim();
    const pickMulti = (k: string) =>
      formData
        .getAll(k)
        .map(v => String(v).trim())
        .filter(Boolean);

    const venue_or_link = pick('cat_venue_or_link');
    const event_time = pick('cat_event_time');
    const target_audience = pick('cat_target_audience');
    const expected_participants = pick('cat_expected_participants');
    const speaker_or_host = pick('cat_speaker_or_host');
    const materials_url = pick('cat_materials_url');
    const onsite_pic = pick('cat_onsite_pic');
    const episode_label = pick('cat_episode_label');
    const guests = pick('cat_guests');
    const podcast_format = pick('cat_podcast_format');
    const campaign_brief = pick('cat_campaign_brief');
    const coverage_types = pickMulti('cat_coverage_types');
    const platforms = pickMulti('cat_platforms');

    const candidate: CategorySpecs = {
      ...(venue_or_link ? { venue_or_link } : {}),
      ...(event_time ? { event_time } : {}),
      ...(target_audience ? { target_audience } : {}),
      ...(expected_participants ? { expected_participants } : {}),
      ...(speaker_or_host ? { speaker_or_host } : {}),
      ...(materials_url ? { materials_url } : {}),
      ...(onsite_pic ? { onsite_pic } : {}),
      ...(episode_label ? { episode_label } : {}),
      ...(guests ? { guests } : {}),
      ...(podcast_format ? { podcast_format } : {}),
      ...(campaign_brief ? { campaign_brief } : {}),
      ...(coverage_types.length > 0 ? { coverage_types } : {}),
      ...(platforms.length > 0 ? { platforms } : {}),
    };
    category_specs = Object.keys(candidate).length > 0 ? candidate : null;
  }

  const fullPayload = {
    ...baseProjectData,
    ...(hasDesignFields ? { design_types, design_specs } : {}),
    ...(hasCategorySpecs ? { category_specs } : {}),
  };

  let { error } = await supabase
    .from('projects')
    .update(fullPayload)
    .eq('id', projectId);

  // Graceful pre-migration fallback if `category_specs` (or `design_specs`) isn't in Supabase yet
  if (error?.code === '42703' || error?.code === 'PGRST204') {
    const withoutCatSpecs = hasDesignFields
      ? { ...baseProjectData, design_types, design_specs }
      : baseProjectData;
    const retry1 = await supabase.from('projects').update(withoutCatSpecs).eq('id', projectId);
    error = retry1.error;
    if (error?.code === '42703' || error?.code === 'PGRST204') {
      const retry2 = await supabase.from('projects').update(baseProjectData).eq('id', projectId);
      error = retry2.error;
    }
  }

  if (error) {
    console.error('Error updating project details:', error);
    return { error: error.message || 'Failed to update project details.' };
  }
  revalidatePath(`/projects/${projectId}`);
  revalidatePath('/');
  return { success: true as const };
}



/**
 * Adds a new video to an existing project.
 */
export async function addVideoToProject(projectId: number, formData: FormData) {
  const supabase = await createClient();
  const title = formData.get('title') as string;
  if (!title) return;

  // A video added mid-project inherits the project's main editor, same as one created with the
  // project. Ordered because a project can carry more than one Main Editor assignment (three
  // do); without it the seeded editor would be whichever row Postgres happened to return.
  // Earliest assignment wins, matching db_backfill_main_editor.sql.
  const [{ data: mainEditorAssignment }, { data: maxPosData }, { data: projectMeta }] =
    await Promise.all([
      supabase
        .from('project_assignments')
        .select('profile_id')
        .eq('project_id', projectId)
        .eq('role', MAIN_EDITOR_ROLE)
        .order('created_at', { ascending: true })
        .order('id', { ascending: true })
        .limit(1)
        .single(),
      supabase
        .from('videos')
        .select('position')
        .eq('project_id', projectId)
        .order('position', { ascending: false })
        .limit(1)
        .single(),
      supabase.from('projects').select('work_scope').eq('id', projectId).single(),
    ]);

  const nextPosition = (maxPosData?.position ?? 0) + 1;
  const isAiVideo =
    formData.get('is_ai_video') === 'on' ||
    isProjectAiOnly(projectMeta?.work_scope as string[] | null | undefined);

  const baseVideo = {
    project_id: projectId,
    title: title,
    status: 'Requested',
    main_editor_id: mainEditorAssignment?.profile_id || null,
    position: nextPosition,
  };

  let { error } = await supabase
    .from('videos')
    .insert(isAiVideo ? { ...baseVideo, is_ai_video: true } : baseVideo);

  if (error?.code === '42703') {
    const retry = await supabase.from('videos').insert(baseVideo);
    error = retry.error;
  }

  if (error) {
    console.error('Error adding video:', error);
    return;
  }
  revalidatePath(`/projects/${projectId}`);
}

/**
 * Moves a video up or down in the list.
 */
export async function moveVideo(formData: FormData) {
  const supabase = await createClient();
  const videoId = Number(formData.get('videoId'));
  const projectId = Number(formData.get('projectId'));
  const direction = formData.get('direction') as 'up' | 'down';

  if (!videoId || !projectId || !direction) return;

  // 1. Get the current video's position
  const { data: currentVideo } = await supabase
    .from('videos')
    .select('id, position')
    .eq('id', videoId)
    .single();

  if (!currentVideo) return;

  const currentPos = currentVideo.position;

  // 2. Find the adjacent video to swap with
  let adjacentQuery = supabase
    .from('videos')
    .select('id, position')
    .eq('project_id', projectId);

  if (direction === 'up') {
    // Find item with position LESS than current, closest to it (DESC)
    adjacentQuery = adjacentQuery
      .lt('position', currentPos)
      .order('position', { ascending: false })
      .limit(1);
  } else {
    // Find item with position GREATER than current, closest to it (ASC)
    adjacentQuery = adjacentQuery
      .gt('position', currentPos)
      .order('position', { ascending: true })
      .limit(1);
  }

  const { data: adjacentVideo } = await adjacentQuery.maybeSingle();

  if (adjacentVideo) {
    // 3. Swap positions
    const { error: error1 } = await supabase
      .from('videos')
      .update({ position: adjacentVideo.position })
      .eq('id', currentVideo.id);

    const { error: error2 } = await supabase
      .from('videos')
      .update({ position: currentVideo.position })
      .eq('id', adjacentVideo.id);

    if (error1 || error2) {
      console.error("Error swapping videos:", error1, error2);
    }
  }

  revalidatePath(`/projects/${projectId}`);
}

/**
 * Deletes a video from a project.
 */
export async function deleteVideo(formData: FormData) {
  const supabase = await createClient();
  const videoId = formData.get('videoId') as string;
  const projectId = formData.get('projectId') as string;
  if (!videoId || !projectId) return;
  const { error } = await supabase.from('videos').delete().eq('id', videoId);
  if (error) {
    console.error('Error deleting video:', error);
    return;
  }
  revalidatePath(`/projects/${projectId}`);
}

/**
 * Updates all details for an individual video.
 */
export async function updateVideo(prevState: FormState, formData: FormData): Promise<FormState> {
  const supabase = await createClient();
  const videoId = formData.get('videoId') as string;
  const projectId = formData.get('projectId') as string;
  if (!videoId || !projectId) return { error: 'Missing ID' };

  const mainEditorId = formData.get('main_editor_id') as string;

  const videoDueDate = formData.get('due_date') as string | null;

  const status = formData.get('status') as string;
  const durationMinutes = Number(formData.get('duration_minutes')) || 0;
  const durationSeconds = Number(formData.get('duration_seconds')) || 0;
  const videoLink = ((formData.get('video_link') as string | null) ?? '').trim();

  // Check category + project assignments to enforce role-aware Done rules on Course Videos
  const [{ data: { user } }, { data: projMeta }] = await Promise.all([
    supabase.auth.getUser(),
    supabase
      .from('projects')
      .select('project_category, project_assignments(profile_id, role)')
      .eq('id', projectId)
      .single(),
  ]);

  const category = normalizeCategory(projMeta?.project_category);
  const isSimpleCategory = category === 'Video Chapel' || category === 'Social Media';

  if (user && status === 'Done' && category === 'Course Video') {
    const { data: userProfile } = await supabase
      .from('profiles')
      .select('role')
      .eq('id', user.id)
      .single();
    const projectIds = (projMeta?.project_assignments ?? [])
      .filter((a: { role: string }) => a.role === 'Instructional Designer')
      .map((a: { profile_id: string }) => a.profile_id);
    if (
      projectIds.length > 0 &&
      userProfile?.role !== 'Admin' &&
      !projectIds.includes(user.id)
    ) {
      return {
        error:
          'Only the project’s Instructional Designer (or lecturer approval) can mark Course Videos as Done.',
      };
    }
  }

  // Require Duration (> 0s) — and Video Link on non-simple projects — before Review or Done
  if (status === 'Review' || status === 'Done') {
    const missingLink = !isSimpleCategory && !videoLink;
    const missingDuration = durationMinutes <= 0 && durationSeconds <= 0;
    if (missingLink && missingDuration) {
      return {
        error: 'Please add a Video Link and Duration before moving this video to Review or Done.',
      };
    }
    if (missingLink) {
      return {
        error: 'Please add a Video Link before moving this video to Review or Done.',
      };
    }
    if (missingDuration) {
      return {
        error: 'Please enter the video Duration before moving this video to Review or Done.',
      };
    }
  }

  const videoData: Record<string, unknown> = {
    title: formData.get('title') as string,
    status,
    // Empty means "inherit the project due date" — store NULL, not ''.
    due_date: videoDueDate?.trim() ? videoDueDate : null,
    duration_minutes: durationMinutes,
    duration_seconds: durationSeconds,
    video_size_mb: formData.get('video_size_mb') ? Number(formData.get('video_size_mb')) : null,
    language: formData.get('language') as string,
    has_english_subtitle: formData.get('has_english_subtitle') === 'on',
    has_indonesian_subtitle: formData.get('has_indonesian_subtitle') === 'on',
    video_link: videoLink,
    main_editor_id: mainEditorId || null,
    notes: formData.get('notes') as string,
    // Clear revision notes if marked as Done
    ...(status === 'Done' ? { revision_notes: null } : {}),
  };

  const hasAiField = formData.has('is_ai_video_present');
  const isAiVideo = formData.get('is_ai_video') === 'on';

  const optionalCols: Record<string, unknown> = {
    ...(status === 'Review' || status === 'Done' ? { audio_done: true } : {}),
    ...(hasAiField ? { is_ai_video: isAiVideo } : {}),
  };

  let { error } = await supabase
    .from('videos')
    .update(
      Object.keys(optionalCols).length > 0 ? { ...videoData, ...optionalCols } : videoData,
    )
    .eq('id', videoId);

  if (error?.code === '42703') {
    const retry = await supabase.from('videos').update(videoData).eq('id', videoId);
    error = retry.error;
  }

  if (error) {
    console.error('Error updating video:', error);
    return { error: 'Failed to update video.' };
  }
  revalidatePath(`/projects/${projectId}`);
  revalidatePath('/');
  revalidatePath('/workload');
  revalidatePath('/my-projects');
  revalidatePath('/analytics');
  return { message: 'Video updated successfully' };
}

/**
 * Updates just the status of a video (for Approval Workflow).
 */
export async function updateVideoStatus(formData: FormData) {
  const supabase = await createClient();
  const videoId = formData.get('videoId') as string;
  const projectId = formData.get('projectId') as string;
  const newStatus = formData.get('newStatus') as string;

  if (!videoId || !projectId || !newStatus) return;

  const updateData: { status: string; revision_notes?: null } = { status: newStatus };
  if (newStatus === 'Done') {
    updateData.revision_notes = null;
    await supabase.from('video_feedback_log').insert({
      video_id: Number(videoId),
      feedback_text: 'Video approved by project team.',
      status_context: 'Approved'
    });
  }

  const { error } = await supabase.from('videos').update(updateData).eq('id', videoId);
  if (error) {
    console.error('Error updating status:', error);
    return;
  }
  revalidatePath(`/projects/${projectId}`);
}

/**
 * Assigns a user (from profiles) to a project with a specific role.
 */
export async function assignTeamMember(projectId: number, prevState: FormState, formData: FormData): Promise<FormState> {
  const supabase = await createClient();
  const profile_id = formData.get('profile_id') as string;
  const role = formData.get('role') as string;

  if (!profile_id || !role) {
    return { message: 'Please select a member and a role.' };
  }

  const { error: assignmentError } = await supabase.from('project_assignments').insert({
    project_id: projectId,
    profile_id,
    role,
  });

  if (assignmentError) {
    console.error('Error assigning team member:', assignmentError);
    return { message: 'Failed to assign member. Check terminal for details.' };
  }

  if (role === MAIN_EDITOR_ROLE) {
    // Two modes, chosen explicitly in the UI (see AssignedTeam):
    //
    //  - default: seed only videos that have no editor. A video that already names someone is
    //    an override — that person did the editing and keeps the credit (AI_README §8).
    //  - reassign_all: take over every video in the project. Needed for a genuine hand-over,
    //    which was previously impossible without editing each video by hand: assigning a
    //    replacement main editor silently credited them with nothing, because by then no video
    //    was null any more.
    const reassignAll = formData.get('reassign_all') === 'on';

    let updateVideos = supabase
      .from('videos')
      .update({ main_editor_id: profile_id })
      .eq('project_id', projectId);

    if (!reassignAll) {
      updateVideos = updateVideos.is('main_editor_id', null);
    }

    const { error: updateVideosError } = await updateVideos;

    if (updateVideosError) {
      console.error('Error auto-assigning main editor to videos:', updateVideosError);
    }
  }

  revalidatePath(`/projects/${projectId}`);
  return { message: '' };
}

/**
 * Removes a team member's assignment from a project.
 */
export async function removeTeamMemberAssignment(prevState: FormState, formData: FormData): Promise<FormState> {
  const supabase = await createClient();
  const assignmentId = formData.get('assignmentId') as string;
  const projectId = formData.get('projectId') as string;
  if (!assignmentId || !projectId) return { message: 'Missing required IDs.' };

  const { error } = await supabase.from('project_assignments').delete().eq('id', assignmentId);
  if (error) {
    console.error('Supabase error removing assignment:', error);
    return { message: 'Failed to remove assignment. Check terminal for details.' };
  }
  revalidatePath(`/projects/${projectId}`);
  return { message: '' };
}

/**
 * Generates a feedback link for a project.
 */
export async function requestFeedback(projectId: number) {
  const supabase = await createClient();
  const { data: existing, error: selectError } = await supabase
    .from('feedback_submission')
    .select('submission_uuid, slug')
    .eq('project_id', projectId)
    .maybeSingle();

  if (selectError) {
    console.error("Error checking for existing feedback:", selectError);
    return { error: 'Database error.' };
  }
  if (existing) {
    return {
      uuid: existing.submission_uuid,
      slug: existing.slug
    };
  }

  // Generate readable slug: "Course-Name-RandomChars"
  // Generate readable slug: "course-name-randomchars"
  const { data: project } = await supabase.from('projects').select('course_name').eq('id', projectId).single();

  const courseName = project?.course_name
    ?.toLowerCase()
    .replace(/[^a-z0-9]+/g, '-') // Replace non-alphanumeric chars with hyphens
    .replace(/^-+|-+$/g, '')     // Trim leading/trailing hyphens
    .slice(0, 40) || 'project';

  const randomChars = Math.random().toString(36).substring(2, 7); // lowercase random chars
  const newSlug = `${courseName}-${randomChars}`;

  const { data: newSubmission, error: insertError } = await supabase
    .from('feedback_submission')
    .insert({
      project_id: projectId,
      slug: newSlug
    })
    .select('submission_uuid, slug')
    .single();

  if (insertError || !newSubmission) {
    console.error("Error creating new feedback submission:", insertError);
    return { error: 'Failed to create feedback link.' };
  }
  revalidatePath(`/projects/${projectId}`);
  return {
    uuid: newSubmission.submission_uuid,
    slug: newSubmission.slug
  };
}

/**
 * Deletes an entire project and all its related data (via cascading).
 */
export async function deleteProject(prevState: FormState, formData: FormData): Promise<FormState> {
  const supabase = await createClient();

  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { error: 'You must be logged in to delete a project.' };

  const { data: profile } = await supabase
    .from('profiles')
    .select('role')
    .eq('id', user.id)
    .single();

  if (profile?.role !== 'Admin') {
    return { error: 'You do not have permission to delete this project.' };
  }

  const projectId = formData.get('projectId') as string;
  if (!projectId) return { error: 'Project ID is missing.' };

  const { error } = await supabase.from('projects').delete().eq('id', projectId);

  if (error) {
    console.error('Error deleting project:', error);
    return { error: 'Database error: Could not delete the project.' };
  }

  revalidatePath('/');
  redirect('/');
}

/**
 * Toggles the project status between 'Active' and 'Done'.
 * Enforces rule: All videos must be 'Done' to mark project as 'Done'.
 */
export async function toggleProjectStatus(projectId: number, newStatus: 'Active' | 'Done' | 'Pending' | 'Cancelled'): Promise<FormState> {
  const supabase = await createClient();

  // Validate only valid statuses
  if (!['Active', 'Done', 'Pending', 'Cancelled'].includes(newStatus)) {
    return { error: 'Invalid status.' };
  }

  // --- VALIDATION RULE: Prevent "Done" unless all videos approved ---
  if (newStatus === 'Done') {
    const { data: videos, error: videoError } = await supabase
      .from('videos')
      .select('status, title')
      .eq('project_id', projectId);

    if (videoError) {
      console.error('Error checking video status:', videoError);
      return { error: 'Database error checking videos.' };
    }

    if (!videos || videos.length === 0) {
      // Optional: Prevent Done if no videos? The user implies "all videos approved", 0 videos is technically all approved? 
      // Let's assume strict compliance: empty project shouldn't probably be "Done" in this context but let's allow it or warn.
      // For safety, let's allow 0 videos to be Done (maybe cancelled project), but if user wants content...
      // Let's stick to: "If there ARE videos, they must be Done".
    } else {
      const incompleteVideos = videos.filter(v => v.status !== 'Done');
      if (incompleteVideos.length > 0) {
        return {
          error: `Cannot mark as Done. ${incompleteVideos.length} video(s) are not approved yet (e.g. "${incompleteVideos[0].title}").`
        };
      }
    }
  }

  const { error } = await supabase
    .from('projects')
    .update({ status: newStatus })
    .eq('id', projectId);

  if (error) {
    console.error('Error updating project status:', error);
    return { error: 'Failed to update project status.' };
  }

  revalidatePath(`/projects/${projectId}`);
  revalidatePath('/');

  return { message: `Project marked as ${newStatus}!` };
}

export async function getVideoFeedbackHistory(videoId: number) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from('video_feedback_log')
    .select('*')
    .eq('video_id', videoId)
    .order('created_at', { ascending: false });

  if (error) {
    console.error('Error fetching feedback history:', error);
    return [];
  }
  return data;
}

export async function markVideoReadyForReview(formData: FormData) {
  const supabase = await createClient();
  const videoId = formData.get('videoId') as string;
  const projectId = formData.get('projectId') as string;
  const completionNotes = formData.get('completionNotes') as string;

  if (!videoId || !projectId) return { error: 'Missing fields' };

  // Verify the video has both a link and duration before handing it over for review
  const [{ data: videoCheck }, { data: { user } }] = await Promise.all([
    supabase
      .from('videos')
      .select('video_link, duration_minutes, duration_seconds')
      .eq('id', videoId)
      .single(),
    supabase.auth.getUser(),
  ]);

  if (videoCheck) {
    const hasLink = Boolean(videoCheck.video_link?.trim());
    const hasDuration =
      (videoCheck.duration_minutes ?? 0) > 0 || (videoCheck.duration_seconds ?? 0) > 0;
    if (!hasLink || !hasDuration) {
      return {
        error: !hasLink && !hasDuration
          ? 'Please click Edit and add both a Video Link and Duration before sending for review.'
          : !hasLink
            ? 'Please click Edit and add a Video Link before sending for review.'
            : 'Please click Edit and enter the video Duration before sending for review.',
      };
    }
  }

  let editorName = 'Editor';
  if (user) {
    const { data: profile } = await supabase
      .from('profiles')
      .select('full_name')
      .eq('id', user.id)
      .single();
    if (profile?.full_name?.trim()) editorName = profile.full_name.trim();
  }

  // Log the resubmission/hand-off in history (attributed to the editor; visible to external reviewer)
  const logText = completionNotes?.trim() || 'Sent updated video for review.';
  const logAttempt = await supabase.from('video_feedback_log').insert({
    video_id: Number(videoId),
    feedback_text: logText,
    status_context: 'Ready for Review',
    author_type: 'editor',
    author_name: editorName,
    author_id: user?.id ?? null,
    visibility: 'external',
  });

  if (logAttempt.error?.code === '42703' || logAttempt.error?.code === 'PGRST204') {
    await supabase.from('video_feedback_log').insert({
      video_id: Number(videoId),
      feedback_text: logText,
      status_context: 'Ready for Review',
    });
  } else if (logAttempt.error) {
    console.error('Error logging feedback history:', logAttempt.error);
  }

  // Move video to Review and clear active revision banner (history stays preserved in log)
  const updateAttempt = await supabase
    .from('videos')
    .update({
      status: 'Review',
      revision_notes: null,
      revision_source: null,
      revision_author_name: null,
    })
    .eq('id', videoId);

  const updateError =
    updateAttempt.error?.code === '42703' || updateAttempt.error?.code === 'PGRST204'
      ? (
          await supabase
            .from('videos')
            .update({ status: 'Review', revision_notes: null })
            .eq('id', videoId)
        ).error
      : updateAttempt.error;

  if (updateError) {
    console.error('Error updating video status:', updateError);
    return { error: 'Failed to update video status.' };
  }

  revalidatePath(`/projects/${projectId}`);
  revalidatePath('/my-projects');
  revalidatePath('/');
  return { success: true };
}

export async function internalRequestRevision(formData: FormData) {
  const supabase = await createClient();
  const videoId = formData.get('videoId') as string;
  const projectId = formData.get('projectId') as string;
  const revisionNotes = ((formData.get('revisionNotes') as string | null) ?? '').trim();
  const needsAudioFix = formData.get('needsAudioFix') === 'true';

  if (!videoId || !projectId || !revisionNotes) {
    return { error: 'Please write clear revision notes before sending feedback.' };
  }

  const { data: { user } } = await supabase.auth.getUser();
  let authorName = 'Instructional Designer';
  let authorType: 'id' | 'admin' = 'id';

  if (user) {
    const { data: profile } = await supabase
      .from('profiles')
      .select('full_name, role')
      .eq('id', user.id)
      .single();
    if (profile?.full_name?.trim()) authorName = profile.full_name.trim();
    if (profile?.role === 'Admin') authorType = 'admin';
    else if (profile?.role === 'Instructional Designer') authorType = 'id';
  }

  // Log internal ID/Admin revision feedback (hidden from public `/feedback/[slug]` portal)
  const logAttempt = await supabase.from('video_feedback_log').insert({
    video_id: Number(videoId),
    feedback_text: revisionNotes,
    status_context: 'Revision Requested',
    author_type: authorType,
    author_name: authorName,
    author_id: user?.id ?? null,
    visibility: 'internal',
  });

  if (logAttempt.error?.code === '42703' || logAttempt.error?.code === 'PGRST204') {
    await supabase.from('video_feedback_log').insert({
      video_id: Number(videoId),
      feedback_text: revisionNotes,
      status_context: 'Revision Requested',
    });
  } else if (logAttempt.error) {
    console.error('Error logging feedback history:', logAttempt.error);
  }

  const updatePayload: Record<string, unknown> = {
    status: 'Video Editing',
    revision_notes: revisionNotes,
    revision_source: authorType,
    revision_author_name: authorName,
  };
  if (needsAudioFix) {
    updatePayload.audio_done = false;
    updatePayload.audio_done_at = null;
  }

  const updateAttempt = await supabase
    .from('videos')
    .update(updatePayload)
    .eq('id', videoId);

  const updateError =
    updateAttempt.error?.code === '42703' || updateAttempt.error?.code === 'PGRST204'
      ? (
          await supabase
            .from('videos')
            .update({
              status: 'Video Editing',
              revision_notes: revisionNotes,
            })
            .eq('id', videoId)
        ).error
      : updateAttempt.error;

  if (updateError) {
    console.error('Error updating video status:', updateError);
    return { error: 'Failed to submit feedback.' };
  }

  revalidatePath(`/projects/${projectId}`);
  revalidatePath('/my-projects');
  revalidatePath('/workload');
  revalidatePath('/');
  return { success: true };
}

/**
 * Allows an Instructional Designer or Admin to approve a video from the Project Detail page,
 * recording an attributed 'Approved' entry in `video_feedback_log` and clearing revision notes.
 */
export async function internalApproveVideo(videoId: number, projectId: number) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  let authorName = 'Team Reviewer';
  let authorType: 'id' | 'admin' = 'id';

  if (user) {
    const { data: profile } = await supabase
      .from('profiles')
      .select('full_name, role')
      .eq('id', user.id)
      .single();
    if (profile?.full_name?.trim()) authorName = profile.full_name.trim();
    if (profile?.role === 'Admin') authorType = 'admin';
  }

  const logAttempt = await supabase.from('video_feedback_log').insert({
    video_id: videoId,
    feedback_text: `Video approved by ${authorName}.`,
    status_context: 'Approved',
    author_type: authorType,
    author_name: authorName,
    author_id: user?.id ?? null,
    visibility: 'external',
  });

  if (logAttempt.error?.code === '42703' || logAttempt.error?.code === 'PGRST204') {
    await supabase.from('video_feedback_log').insert({
      video_id: videoId,
      feedback_text: `Video approved by ${authorName}.`,
      status_context: 'Approved',
    });
  }

  const updateAttempt = await supabase
    .from('videos')
    .update({
      status: 'Done',
      revision_notes: null,
      revision_source: null,
      revision_author_name: null,
    })
    .eq('id', videoId)
    .eq('project_id', projectId);

  const updateError =
    updateAttempt.error?.code === '42703' || updateAttempt.error?.code === 'PGRST204'
      ? (
          await supabase
            .from('videos')
            .update({ status: 'Done', revision_notes: null })
            .eq('id', videoId)
            .eq('project_id', projectId)
        ).error
      : updateAttempt.error;

  if (updateError) {
    console.error('Error approving video internally:', updateError);
    return { error: 'Failed to approve video.' };
  }

  revalidatePath(`/projects/${projectId}`);
  revalidatePath('/my-projects');
  revalidatePath('/workload');
  revalidatePath('/');
  return { success: true };
}

/**
 * Updates a single video's per-video due date override (or clears it to NULL to inherit project.due_date).
 */
export async function updateVideoDueDate(
  videoId: number,
  projectId: number,
  dueDate: string | null,
): Promise<{ success: true } | { error: string }> {
  const supabase = await createClient();
  const normalized = dueDate?.trim() ? dueDate.trim() : null;

  const { error } = await supabase
    .from('videos')
    .update({ due_date: normalized })
    .eq('id', videoId)
    .eq('project_id', projectId);

  if (error) {
    console.error('Error updating video due date:', error);
    return { error: error.message || 'Failed to update video deadline.' };
  }

  revalidatePath(`/projects/${projectId}`);
  revalidatePath('/');
  revalidatePath('/workload');
  revalidatePath('/my-projects');
  revalidatePath('/analytics');
  return { success: true };
}

/**
 * Batch-updates per-video due dates across a project (used by the Schedule Deadlines modal).
 */
export async function batchUpdateVideoDueDates(
  projectId: number,
  updates: { videoId: number; dueDate: string | null }[],
): Promise<{ success: true; updated: number } | { error: string }> {
  if (!updates.length) return { success: true, updated: 0 };
  const supabase = await createClient();

  const results = await Promise.all(
    updates.map(u =>
      supabase
        .from('videos')
        .update({ due_date: u.dueDate?.trim() ? u.dueDate.trim() : null })
        .eq('id', u.videoId)
        .eq('project_id', projectId),
    ),
  );

  const failed = results.find(r => r.error);
  if (failed?.error) {
    console.error('Error batch-updating video due dates:', failed.error);
    return { error: failed.error.message || 'Failed to update one or more video deadlines.' };
  }

  revalidatePath(`/projects/${projectId}`);
  revalidatePath('/');
  revalidatePath('/workload');
  revalidatePath('/my-projects');
  revalidatePath('/analytics');
  return { success: true, updated: updates.length };
}

/**
 * Adds a non-video deliverable (graphic design asset, slide deck, photo set, etc.) to a project.
 */
export async function addDeliverable(
  projectId: number,
  input: {
    title: string;
    deliverable_type: string;
    assignee_id?: string | null;
    due_date?: string | null;
    asset_url?: string | null;
    notes?: string | null;
  },
): Promise<{ success: true } | { error: string }> {
  const title = input.title.trim();
  if (!title) return { error: 'Please enter a deliverable title.' };
  const supabase = await createClient();

  const { data: maxPosData } = await supabase
    .from('project_deliverables')
    .select('position')
    .eq('project_id', projectId)
    .order('position', { ascending: false })
    .limit(1)
    .maybeSingle();

  const nextPosition = (maxPosData?.position ?? 0) + 1;

  const { error } = await supabase.from('project_deliverables').insert({
    project_id: projectId,
    title,
    deliverable_type: input.deliverable_type.trim() || 'Graphic Design',
    assignee_id: input.assignee_id?.trim() || null,
    due_date: input.due_date?.trim() || null,
    asset_url: input.asset_url?.trim() || null,
    notes: input.notes?.trim() || null,
    status: 'Requested',
    position: nextPosition,
  });

  if (error) {
    console.error('Error adding deliverable:', error);
    return { error: error.message || 'Failed to add deliverable.' };
  }

  revalidatePath(`/projects/${projectId}`);
  revalidatePath('/');
  revalidatePath('/workload');
  revalidatePath('/my-projects');
  revalidatePath('/reports');
  return { success: true };
}

/**
 * Updates a non-video deliverable (status, due date, assignee, title, asset link, notes).
 */
export async function updateDeliverable(
  deliverableId: number,
  projectId: number,
  patch: {
    title?: string;
    deliverable_type?: string;
    assignee_id?: string | null;
    status?: 'Requested' | 'In Progress' | 'Review' | 'Done';
    due_date?: string | null;
    asset_url?: string | null;
    notes?: string | null;
  },
): Promise<{ success: true } | { error: string }> {
  const supabase = await createClient();
  const updateData: Record<string, unknown> = {};
  if (patch.title !== undefined) updateData.title = patch.title.trim();
  if (patch.deliverable_type !== undefined) updateData.deliverable_type = patch.deliverable_type.trim();
  if (patch.assignee_id !== undefined) updateData.assignee_id = patch.assignee_id?.trim() || null;
  if (patch.status !== undefined) updateData.status = patch.status;
  if (patch.due_date !== undefined) updateData.due_date = patch.due_date?.trim() || null;
  if (patch.asset_url !== undefined) updateData.asset_url = patch.asset_url?.trim() || null;
  if (patch.notes !== undefined) updateData.notes = patch.notes?.trim() || null;

  const extraUpdate: Record<string, unknown> = { ...updateData };
  if (patch.status === 'Review' || patch.status === 'Done') {
    extraUpdate.revision_notes = null;
    extraUpdate.revision_source = null;
    extraUpdate.revision_author_name = null;
  }

  let { error } = await supabase
    .from('project_deliverables')
    .update(extraUpdate)
    .eq('id', deliverableId)
    .eq('project_id', projectId);

  if (error?.code === '42703' || error?.code === 'PGRST204') {
    const retry = await supabase
      .from('project_deliverables')
      .update(updateData)
      .eq('id', deliverableId)
      .eq('project_id', projectId);
    error = retry.error;
  }

  if (error) {
    console.error('Error updating deliverable:', error);
    return { error: error.message || 'Failed to update deliverable.' };
  }

  // Record internal status transition audit log when table exists
  if (patch.status === 'Review' || patch.status === 'Done') {
    await supabase.from('deliverable_feedback_log').insert({
      deliverable_id: deliverableId,
      feedback_text:
        patch.status === 'Review'
          ? 'Sent to client for review.'
          : 'Marked as Done by team.',
      status_context: patch.status === 'Review' ? 'Ready for Review' : 'Approved',
      author_type: 'editor',
      visibility: 'external',
    });
  }

  revalidatePath(`/projects/${projectId}`);
  revalidatePath('/');
  revalidatePath('/workload');
  revalidatePath('/my-projects');
  revalidatePath('/reports');
  return { success: true };
}

/**
 * Reorders a deliverable up or down within a project (mirrors moveVideo).
 */
export async function moveDeliverable(
  projectId: number,
  deliverableId: number,
  direction: 'up' | 'down',
): Promise<{ success: true } | { error: string }> {
  const supabase = await createClient();
  const { data: items, error } = await supabase
    .from('project_deliverables')
    .select('id, position')
    .eq('project_id', projectId)
    .order('position', { ascending: true })
    .order('id', { ascending: true });

  if (error || !items) {
    return { error: error?.message || 'Could not reorder deliverable.' };
  }

  const idx = items.findIndex(i => i.id === deliverableId);
  if (idx === -1) return { success: true };
  const targetIdx = direction === 'up' ? idx - 1 : idx + 1;
  if (targetIdx < 0 || targetIdx >= items.length) return { success: true };

  // Normalize sequential positions if duplicates exist, then swap idx <-> targetIdx
  const reordered = [...items];
  const [moved] = reordered.splice(idx, 1);
  reordered.splice(targetIdx, 0, moved);

  await Promise.all(
    reordered.map((item, pos) =>
      supabase
        .from('project_deliverables')
        .update({ position: pos + 1 })
        .eq('id', item.id)
        .eq('project_id', projectId),
    ),
  );

  revalidatePath(`/projects/${projectId}`);
  revalidatePath('/');
  revalidatePath('/my-projects');
  return { success: true };
}

/**
 * Bulk-creates deliverables (e.g. 1-click "Generate from Design Brief").
 */
export async function bulkAddDeliverables(
  projectId: number,
  items: { title: string; deliverable_type: string; assignee_id?: string | null }[],
): Promise<{ success: true; added: number } | { error: string }> {
  const clean = items
    .map(i => ({
      title: i.title.trim(),
      deliverable_type: i.deliverable_type.trim() || 'Graphic Design',
      assignee_id: i.assignee_id?.trim() || null,
    }))
    .filter(i => i.title.length > 0);
  if (clean.length === 0) return { error: 'Nothing to add.' };

  const supabase = await createClient();
  const { data: maxPosData } = await supabase
    .from('project_deliverables')
    .select('position')
    .eq('project_id', projectId)
    .order('position', { ascending: false })
    .limit(1)
    .maybeSingle();

  const startPos = (maxPosData?.position ?? 0) + 1;
  const rows = clean.map((item, idx) => ({
    project_id: projectId,
    title: item.title,
    deliverable_type: item.deliverable_type,
    assignee_id: item.assignee_id,
    status: 'Requested',
    position: startPos + idx,
  }));

  const { error } = await supabase.from('project_deliverables').insert(rows);
  if (error) {
    console.error('Error bulk-adding deliverables:', error);
    return { error: error.message || 'Failed to add deliverables.' };
  }

  revalidatePath(`/projects/${projectId}`);
  revalidatePath('/');
  revalidatePath('/workload');
  revalidatePath('/my-projects');
  revalidatePath('/reports');
  return { success: true, added: rows.length };
}

/**
 * Batch-updates per-deliverable deadlines (mirrors bulkUpdateVideoDeadlines).
 */
export async function bulkUpdateDeliverableDeadlines(
  projectId: number,
  updates: { id: number; due_date: string | null }[],
): Promise<{ success: true } | { error: string }> {
  const supabase = await createClient();
  for (const u of updates) {
    const { error } = await supabase
      .from('project_deliverables')
      .update({ due_date: u.due_date?.trim() || null })
      .eq('id', u.id)
      .eq('project_id', projectId);
    if (error) {
      console.error('Error updating deliverable deadline:', error);
      return { error: error.message || 'Failed to save deliverable deadlines.' };
    }
  }
  revalidatePath(`/projects/${projectId}`);
  revalidatePath('/');
  revalidatePath('/workload');
  revalidatePath('/my-projects');
  return { success: true };
}

/**
 * Deletes a non-video deliverable from a project.
 */
export async function deleteDeliverable(
  deliverableId: number,
  projectId: number,
): Promise<{ success: true } | { error: string }> {
  const supabase = await createClient();
  const { error } = await supabase
    .from('project_deliverables')
    .delete()
    .eq('id', deliverableId)
    .eq('project_id', projectId);

  if (error) {
    console.error('Error deleting deliverable:', error);
    return { error: error.message || 'Failed to delete deliverable.' };
  }

  revalidatePath(`/projects/${projectId}`);
  revalidatePath('/');
  revalidatePath('/workload');
  revalidatePath('/my-projects');
  revalidatePath('/reports');
  return { success: true };
}

/**
 * 1-click parallel audio toggle for Sound Engineers (and Admins / IDs).
 * Moving a video to Review or Done also sets audio_done = true automatically.
 */
export async function toggleVideoAudioDone(
  videoId: number,
  projectId: number,
  audioDone: boolean,
): Promise<{ success: true } | { error: string }> {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { error: 'You must be signed in.' };

  const [{ data: profile }, { data: assignments }, { data: videoRow }] = await Promise.all([
    supabase.from('profiles').select('role, default_project_role').eq('id', user.id).single(),
    supabase
      .from('project_assignments')
      .select('profile_id, role')
      .eq('project_id', projectId)
      .eq('profile_id', user.id),
    supabase.from('videos').select('main_editor_id, revision_notes').eq('id', videoId).single(),
  ]);

  const isSoundOrLeader =
    profile?.role === 'Admin' ||
    profile?.role === 'Instructional Designer' ||
    profile?.default_project_role === 'Sound Engineer' ||
    (assignments ?? []).some(a => a.role === 'Sound Engineer' || a.role === 'Instructional Designer');

  // Video editors can also flag a revision as needing audio rework (setting audio_done = false),
  // while marking audio done stays with the Sound Engineer, ID, or Admin.
  const canFlagAudioRework =
    !audioDone &&
    Boolean(videoRow?.revision_notes) &&
    (videoRow?.main_editor_id === user.id || (assignments ?? []).length > 0);

  if (!isSoundOrLeader && !canFlagAudioRework) {
    return { error: 'Only the Sound Engineer, Instructional Designer, or Admin can mark audio as done.' };
  }

  const { error } = await supabase
    .from('videos')
    .update({
      audio_done: audioDone,
      audio_done_at: audioDone ? new Date().toISOString() : null,
    })
    .eq('id', videoId)
    .eq('project_id', projectId);

  if (error) {
    if (error.code === '42703') {
      return {
        error: 'Please run db_schema_video_audio_done.sql in Supabase first to enable audio tracking.',
      };
    }
    console.error('Error toggling video audio_done:', error);
    return { error: error.message || 'Failed to update audio status.' };
  }

  revalidatePath(`/projects/${projectId}`);
  revalidatePath('/workload');
  revalidatePath('/my-projects');
  revalidatePath('/analytics');
  return { success: true };
}

/**
 * 1-click status transition on a video row (with optional delivery info when moving to Review / Done).
 * Enforces:
 *   - Sound-Engineer-only users cannot edit main video status (they use the Audio Done toggle).
 *   - Course Videos with an assigned Instructional Designer can only be manually marked Done by that ID or Admin.
 *   - Review / Done requires Duration (>0s) and, on standard flows, a Video Link.
 *   - Moving to Review or Done automatically marks `audio_done = true`.
 */
export async function quickUpdateVideoStatus(
  projectId: number,
  videoId: number,
  newStatus: string,
  completion?: {
    video_link?: string;
    duration_minutes?: number;
    duration_seconds?: number;
    video_size_mb?: number | null;
    has_english_subtitle?: boolean;
    has_indonesian_subtitle?: boolean;
    completion_notes?: string;
  },
): Promise<{ success: true } | { error: string }> {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { error: 'You must be signed in.' };

  const [{ data: profile }, { data: project }, { data: video }] = await Promise.all([
    supabase.from('profiles').select('role').eq('id', user.id).single(),
    supabase
      .from('projects')
      .select('project_category, project_assignments(profile_id, role)')
      .eq('id', projectId)
      .single(),
    supabase
      .from('videos')
      .select('id, status, main_editor_id, video_link, duration_minutes, duration_seconds, video_size_mb')
      .eq('id', videoId)
      .eq('project_id', projectId)
      .single(),
  ]);

  if (!project || !video) return { error: 'Video not found.' };

  const assignments = (project.project_assignments ?? []) as { profile_id: string; role: string }[];
  const myRoles = assignments.filter(a => a.profile_id === user.id).map(a => a.role);
  const isAdmin = profile?.role === 'Admin';
  const isGlobalId = profile?.role === 'Instructional Designer';
  const isProjectId = myRoles.includes('Instructional Designer');
  const isSoundEngineerOnly =
    !isAdmin &&
    !isGlobalId &&
    myRoles.length > 0 &&
    myRoles.every(r => r === 'Sound Engineer') &&
    video.main_editor_id !== user.id;

  if (isSoundEngineerOnly) {
    return {
      error: 'Sound Engineers use the Audio Done toggle; video status is updated by the video editor or ID.',
    };
  }

  const category = normalizeCategory(project.project_category);
  const isSimpleCategory = category === 'Video Chapel' || category === 'Social Media';

  // Enforce ID-only manual Done on Course Videos that have an ID assigned
  const projectIdUsers = assignments
    .filter(a => a.role === 'Instructional Designer')
    .map(a => a.profile_id);

  if (newStatus === 'Done' && category === 'Course Video' && projectIdUsers.length > 0) {
    if (!isAdmin && !isProjectId) {
      return {
        error:
          'Only the project’s Instructional Designer (or lecturer approval) can mark Course Videos as Done.',
      };
    }
  }

  const finalLink =
    completion?.video_link !== undefined ? completion.video_link.trim() : (video.video_link ?? '').trim();
  const finalMinutes =
    completion?.duration_minutes !== undefined ? completion.duration_minutes : (video.duration_minutes ?? 0);
  const finalSeconds =
    completion?.duration_seconds !== undefined ? completion.duration_seconds : (video.duration_seconds ?? 0);

  if (newStatus === 'Review' || newStatus === 'Done') {
    const missingLink = !isSimpleCategory && !finalLink;
    const missingDuration = finalMinutes <= 0 && finalSeconds <= 0;
    if (missingLink && missingDuration) {
      return { error: 'Please add both a Video Link and Duration first.' };
    }
    if (missingLink) {
      return { error: 'Please add a Video Link first.' };
    }
    if (missingDuration) {
      return { error: 'Please enter the video Duration first.' };
    }
  }

  const updatePayload: Record<string, unknown> = {
    status: newStatus,
    ...(completion?.video_link !== undefined ? { video_link: finalLink } : {}),
    ...(completion?.duration_minutes !== undefined ? { duration_minutes: finalMinutes } : {}),
    ...(completion?.duration_seconds !== undefined ? { duration_seconds: finalSeconds } : {}),
    ...(completion?.video_size_mb !== undefined ? { video_size_mb: completion.video_size_mb } : {}),
    ...(completion?.has_english_subtitle !== undefined
      ? { has_english_subtitle: completion.has_english_subtitle }
      : {}),
    ...(completion?.has_indonesian_subtitle !== undefined
      ? { has_indonesian_subtitle: completion.has_indonesian_subtitle }
      : {}),
    ...(newStatus === 'Done' || newStatus === 'Review' ? { revision_notes: null } : {}),
  };

  let { error } = await supabase
    .from('videos')
    .update(
      newStatus === 'Review' || newStatus === 'Done'
        ? { ...updatePayload, audio_done: true }
        : updatePayload,
    )
    .eq('id', videoId)
    .eq('project_id', projectId);

  if (error?.code === '42703') {
    const retry = await supabase
      .from('videos')
      .update(updatePayload)
      .eq('id', videoId)
      .eq('project_id', projectId);
    error = retry.error;
  }

  if (error) {
    console.error('Error updating video status:', error);
    return { error: error.message || 'Failed to update video status.' };
  }

  // Write clear audit history when transitioning to Review or Done
  if (newStatus === 'Done' && video.status !== 'Done') {
    const feedbackText = isProjectId
      ? 'Approved by Instructional Designer.'
      : isAdmin
        ? 'Marked as Done by Admin.'
        : 'Marked as Done by editor.';
    await supabase.from('video_feedback_log').insert({
      video_id: videoId,
      feedback_text: feedbackText,
      status_context: 'Approved',
    });
  } else if (newStatus === 'Review' && video.status !== 'Review') {
    await supabase.from('video_feedback_log').insert({
      video_id: videoId,
      feedback_text: completion?.completion_notes?.trim() || 'Sent to lecturer for review.',
      status_context: 'Ready for Review',
    });
  }

  revalidatePath(`/projects/${projectId}`);
  revalidatePath('/');
  revalidatePath('/workload');
  revalidatePath('/my-projects');
  revalidatePath('/analytics');
  revalidatePath('/reports');
  return { success: true };
}