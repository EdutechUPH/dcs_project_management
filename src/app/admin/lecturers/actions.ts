// src/app/admin/lecturers/actions.ts
'use server';

import { createClient } from '@/lib/supabase/server';
import { revalidatePath } from 'next/cache';
import { cleanEmail, cleanText, findPotentialNameMatches } from '@/lib/normalize';
import { type LecturerDirectoryItem } from '@/lib/types';

export type DuplicateCandidate = LecturerDirectoryItem;

export type AddLecturerState = {
  error: string | null;
  data: LecturerDirectoryItem | null;
  /** Set when an exact email match exists (hard block — offers 1-click Use & Link). */
  emailConflict?: DuplicateCandidate | null;
  /** Set when an exact or similar canonical name exists (soft warning with opt-in override). */
  nameConflicts?: DuplicateCandidate[] | null;
  /** True when an exact canonical name exists and the user left email blank. */
  requireEmailForSameName?: boolean;
} | null;

type RawLecturerJoinRow = {
  id: number;
  name: string;
  email: string | null;
  is_active?: boolean | null;
  lecturer_faculty_join?: {
    faculty_id: number;
    faculties: { name: string; short_name?: string | null } | null;
  }[] | null;
  lecturer_unit_join?: {
    university_unit_id: number;
    university_units: { name: string } | null;
  }[] | null;
};

function toDirectoryItem(row: RawLecturerJoinRow): LecturerDirectoryItem {
  const facultyJoins = row.lecturer_faculty_join ?? [];
  const faculty_ids: number[] = [];
  const faculty_names: string[] = [];
  for (const j of facultyJoins) {
    if (typeof j.faculty_id === 'number') faculty_ids.push(j.faculty_id);
    const label = j.faculties?.short_name || j.faculties?.name;
    if (label) faculty_names.push(label);
  }

  const unitJoins = row.lecturer_unit_join ?? [];
  const unit_ids: number[] = [];
  const unit_names: string[] = [];
  for (const j of unitJoins) {
    if (typeof j.university_unit_id === 'number') unit_ids.push(j.university_unit_id);
    if (j.university_units?.name) unit_names.push(j.university_units.name);
  }

  return {
    id: row.id,
    name: cleanText(row.name),
    email: cleanEmail(row.email),
    is_active: row.is_active ?? true,
    faculty_ids,
    faculty_names,
    unit_ids,
    unit_names,
  };
}

async function fetchAllDirectoryRows(
  supabase: Awaited<ReturnType<typeof createClient>>,
): Promise<{ data: LecturerDirectoryItem[]; error: string | null }> {
  const withUnits = await supabase
    .from('lecturers')
    .select(
      'id, name, email, lecturer_faculty_join(faculty_id, faculties(name, short_name)), lecturer_unit_join(university_unit_id, university_units(name))',
    );

  if (!withUnits.error) {
    return {
      data: ((withUnits.data ?? []) as unknown as RawLecturerJoinRow[]).map(toDirectoryItem),
      error: null,
    };
  }

  // Fallback if `db_schema_lecturer_units.sql` has not been applied yet
  const fallback = await supabase
    .from('lecturers')
    .select('id, name, email, lecturer_faculty_join(faculty_id, faculties(name, short_name))');

  if (fallback.error) {
    return { data: [], error: fallback.error.message };
  }

  return {
    data: ((fallback.data ?? []) as unknown as RawLecturerJoinRow[]).map(toDirectoryItem),
    error: null,
  };
}

async function fetchSingleDirectoryItem(
  supabase: Awaited<ReturnType<typeof createClient>>,
  lecturerId: number,
): Promise<{ data: LecturerDirectoryItem | null; error: string | null }> {
  const withUnits = await supabase
    .from('lecturers')
    .select(
      'id, name, email, lecturer_faculty_join(faculty_id, faculties(name, short_name)), lecturer_unit_join(university_unit_id, university_units(name))',
    )
    .eq('id', lecturerId)
    .single();

  if (!withUnits.error && withUnits.data) {
    return {
      data: toDirectoryItem(withUnits.data as unknown as RawLecturerJoinRow),
      error: null,
    };
  }

  const fallback = await supabase
    .from('lecturers')
    .select('id, name, email, lecturer_faculty_join(faculty_id, faculties(name, short_name))')
    .eq('id', lecturerId)
    .single();

  if (fallback.error || !fallback.data) {
    return { data: null, error: fallback.error?.message || 'Person not found.' };
  }

  return {
    data: toDirectoryItem(fallback.data as unknown as RawLecturerJoinRow),
    error: null,
  };
}

export async function addLecturer(
  _prevState: AddLecturerState,
  formData: FormData,
): Promise<NonNullable<AddLecturerState>> {
  const supabase = await createClient();
  const name = cleanText(formData.get('name') as string | null);
  const email = cleanEmail(formData.get('email') as string | null);
  const confirmDuplicateName = formData.get('confirm_duplicate_name') === '1';
  const facultyIds = formData
    .getAll('faculty_ids')
    .map(v => parseInt(String(v), 10))
    .filter(n => Number.isFinite(n) && n > 0);
  const unitIds = formData
    .getAll('unit_ids')
    .map(v => parseInt(String(v), 10))
    .filter(n => Number.isFinite(n) && n > 0);

  if (!name) {
    return { error: 'Name is required.', data: null };
  }

  const { data: existing, error: fetchError } = await fetchAllDirectoryRows(supabase);
  if (fetchError) {
    console.error('Error checking existing lecturers:', fetchError);
    return { error: 'Could not verify existing directory entries. Please try again.', data: null };
  }

  // 1. Exact email conflict -> hard block, return the matching person for 1-click Use & Link
  if (email) {
    const emailMatch = existing.find(l => l.email && l.email === email);
    if (emailMatch) {
      return {
        error: `This email already belongs to ${emailMatch.name}.`,
        data: null,
        emailConflict: emailMatch,
      };
    }
  }

  // 2. Canonical name conflict -> warn & offer Use Existing, or allow explicit override
  const nameMatches = findPotentialNameMatches(name, existing);
  if (nameMatches.length > 0) {
    const hasExactName = nameMatches.some(m => m.kind === 'exact');
    const candidates = nameMatches.map(m => m.item);

    if (!confirmDuplicateName) {
      return {
        error: null,
        data: null,
        nameConflicts: candidates,
        requireEmailForSameName: hasExactName && !email,
      };
    }

    if (hasExactName && !email) {
      return {
        error:
          'Someone with this exact name already exists. Please enter an email address so team members can tell them apart.',
        data: null,
        nameConflicts: candidates,
        requireEmailForSameName: true,
      };
    }
  }

  // 3. Insert cleaned record
  const { data: created, error: createError } = await supabase
    .from('lecturers')
    .insert({ name, email })
    .select('id, name, email')
    .single();

  if (createError || !created) {
    console.error('Error creating lecturer:', createError);
    if (createError?.code === '23505') {
      return { error: 'Someone with this email already exists.', data: null };
    }
    return { error: createError?.message || 'Failed to save person.', data: null };
  }

  // 4. Assign faculties & university units (if any)
  const uniqueFacultyIds = Array.from(new Set(facultyIds));
  if (uniqueFacultyIds.length > 0) {
    const { error: assignError } = await supabase
      .from('lecturer_faculty_join')
      .upsert(
        uniqueFacultyIds.map(faculty_id => ({ lecturer_id: created.id, faculty_id })),
        { onConflict: 'lecturer_id,faculty_id', ignoreDuplicates: true },
      );
    if (assignError) console.error('Error assigning faculties:', assignError);
  }

  const uniqueUnitIds = Array.from(new Set(unitIds));
  if (uniqueUnitIds.length > 0) {
    const { error: unitError } = await supabase
      .from('lecturer_unit_join')
      .upsert(
        uniqueUnitIds.map(university_unit_id => ({
          lecturer_id: created.id,
          university_unit_id,
        })),
        { onConflict: 'lecturer_id,university_unit_id', ignoreDuplicates: true },
      );
    if (unitError && unitError.code !== '42P01') {
      console.error('Error assigning university units:', unitError);
    }
  }

  const { data: fullCreated } = await fetchSingleDirectoryItem(supabase, created.id);
  const directoryItem = fullCreated ?? {
    id: created.id,
    name: created.name,
    email: created.email,
    is_active: true,
    faculty_ids: uniqueFacultyIds,
    faculty_names: [],
    unit_ids: uniqueUnitIds,
    unit_names: [],
  };

  revalidatePath('/admin/lecturers');
  revalidatePath('/projects/new');
  return { error: null, data: directoryItem };
}

/**
 * Idempotently link an existing person to any combination of Faculties and/or University Units.
 */
export async function linkLecturerToAffiliations(
  lecturerId: number,
  facultyIds: number[],
  unitIds: number[],
): Promise<{ error: string | null; data: LecturerDirectoryItem | null }> {
  const supabase = await createClient();
  const uniqueFacultyIds = Array.from(
    new Set(facultyIds.filter(n => Number.isFinite(n) && n > 0)),
  );
  const uniqueUnitIds = Array.from(
    new Set(unitIds.filter(n => Number.isFinite(n) && n > 0)),
  );

  if (uniqueFacultyIds.length > 0) {
    const { error: upsertError } = await supabase
      .from('lecturer_faculty_join')
      .upsert(
        uniqueFacultyIds.map(faculty_id => ({ lecturer_id: lecturerId, faculty_id })),
        { onConflict: 'lecturer_id,faculty_id', ignoreDuplicates: true },
      );

    if (upsertError) {
      console.error('Error linking person to faculties:', upsertError);
      return { error: upsertError.message, data: null };
    }
  }

  if (uniqueUnitIds.length > 0) {
    const { error: unitError } = await supabase
      .from('lecturer_unit_join')
      .upsert(
        uniqueUnitIds.map(university_unit_id => ({
          lecturer_id: lecturerId,
          university_unit_id,
        })),
        { onConflict: 'lecturer_id,university_unit_id', ignoreDuplicates: true },
      );

    if (unitError && unitError.code !== '42P01') {
      console.error('Error linking person to university units:', unitError);
      return { error: unitError.message, data: null };
    }
  }

  const { data: updated, error: fetchError } = await fetchSingleDirectoryItem(supabase, lecturerId);
  if (fetchError || !updated) {
    return { error: fetchError || 'Person not found.', data: null };
  }

  revalidatePath('/admin/lecturers');
  revalidatePath('/projects/new');
  return { error: null, data: updated };
}

export async function linkLecturerToFaculties(
  lecturerId: number,
  facultyIds: number[],
): Promise<{ error: string | null; data: LecturerDirectoryItem | null }> {
  return linkLecturerToAffiliations(lecturerId, facultyIds, []);
}

export async function linkLecturerToUnits(
  lecturerId: number,
  unitIds: number[],
): Promise<{ error: string | null; data: LecturerDirectoryItem | null }> {
  return linkLecturerToAffiliations(lecturerId, [], unitIds);
}

export async function deleteLecturer(formData: FormData) {
  const supabase = await createClient();
  const id = Number(formData.get('id'));
  if (!Number.isFinite(id) || id <= 0) return;

  // Protect referential integrity server-side as well as client-side (AI_README §9)
  const { count } = await supabase
    .from('projects')
    .select('id', { count: 'exact', head: true })
    .eq('lecturer_id', id);

  if ((count ?? 0) > 0) {
    console.error(`Blocked deleting lecturer ${id}: still referenced by ${count} project(s).`);
    return;
  }

  const { error } = await supabase.from('lecturers').delete().eq('id', id);
  if (error) {
    console.error('Error deleting lecturer:', error);
    return;
  }

  revalidatePath('/admin/lecturers');
  revalidatePath('/projects/new');
}

export async function updateLecturer(
  formData: FormData,
): Promise<{ error: string | null; success?: boolean }> {
  const supabase = await createClient();
  const id = Number(formData.get('id'));
  const name = cleanText(formData.get('name') as string | null);
  const email = cleanEmail(formData.get('email') as string | null);
  const updateAffiliations = formData.get('affiliations_present') === '1';
  const updateUnits = formData.get('units_section_present') === '1';

  if (!Number.isFinite(id) || id <= 0 || !name) {
    return { error: 'Name is required.' };
  }

  if (email) {
    const { data: collision } = await supabase
      .from('lecturers')
      .select('id, name')
      .ilike('email', email)
      .neq('id', id)
      .maybeSingle();

    if (collision) {
      return { error: `That email is already assigned to ${collision.name}.` };
    }
  }

  const { error } = await supabase.from('lecturers').update({ name, email }).eq('id', id);
  if (error) {
    console.error('Error updating lecturer:', error);
    return { error: error.message };
  }

  // Forward-only affiliation updates (historical projects keep their saved faculty_id/lecturer_id)
  if (updateAffiliations) {
    const selectedFacultyIds = Array.from(
      new Set(
        formData
          .getAll('faculty_ids')
          .map(v => parseInt(String(v), 10))
          .filter(n => Number.isFinite(n) && n > 0),
      ),
    );

    const { error: delFacError } = await supabase
      .from('lecturer_faculty_join')
      .delete()
      .eq('lecturer_id', id);
    if (delFacError) {
      console.error('Error clearing faculty links:', delFacError);
      return { error: delFacError.message };
    }

    if (selectedFacultyIds.length > 0) {
      const { error: insFacError } = await supabase
        .from('lecturer_faculty_join')
        .insert(selectedFacultyIds.map(faculty_id => ({ lecturer_id: id, faculty_id })));
      if (insFacError) {
        console.error('Error saving faculty links:', insFacError);
        return { error: insFacError.message };
      }
    }

    if (updateUnits) {
      const selectedUnitIds = Array.from(
        new Set(
          formData
            .getAll('unit_ids')
            .map(v => parseInt(String(v), 10))
            .filter(n => Number.isFinite(n) && n > 0),
        ),
      );

      const { error: delUnitError } = await supabase
        .from('lecturer_unit_join')
        .delete()
        .eq('lecturer_id', id);

      if (delUnitError && delUnitError.code !== '42P01') {
        console.error('Error clearing unit links:', delUnitError);
        return { error: delUnitError.message };
      }

      if (!delUnitError && selectedUnitIds.length > 0) {
        const { error: insUnitError } = await supabase.from('lecturer_unit_join').insert(
          selectedUnitIds.map(university_unit_id => ({
            lecturer_id: id,
            university_unit_id,
          })),
        );
        if (insUnitError && insUnitError.code !== '42P01') {
          console.error('Error saving unit links:', insUnitError);
          return { error: insUnitError.message };
        }
      }
    }
  }

  revalidatePath('/admin');
  revalidatePath('/admin/lecturers');
  revalidatePath(`/admin/lecturers/${id}/assign`);
  revalidatePath('/projects/new');
  return { error: null, success: true };
}

export async function setLecturerActiveStatus(
  lecturerId: number,
  isActive: boolean,
): Promise<{ error: string | null; success?: boolean }> {
  const supabase = await createClient();
  if (!Number.isFinite(lecturerId) || lecturerId <= 0) {
    return { error: 'Invalid ID.' };
  }

  const { error } = await supabase
    .from('lecturers')
    .update({ is_active: isActive })
    .eq('id', lecturerId);

  if (error) {
    console.error('Error toggling lecturer active status:', error);
    return { error: error.message };
  }

  revalidatePath('/admin/lecturers');
  revalidatePath('/projects/new');
  return { error: null, success: true };
}

/**
 * Admin-only safe merge: moves all projects, faculty links, and university unit links
 * from `sourceId` onto `targetId`, carries over email if `targetId` lacks one, then
 * removes `sourceId`. Zero projects or KPIs are lost.
 */
export async function mergeLecturers(
  sourceId: number,
  targetId: number,
): Promise<{ error: string | null; movedProjects?: number }> {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { error: 'Not signed in.' };

  const { data: profile } = await supabase
    .from('profiles')
    .select('role')
    .eq('id', user.id)
    .single();
  if (profile?.role !== 'Admin') {
    return { error: 'Only Admins can merge duplicate records.' };
  }

  if (!Number.isFinite(sourceId) || !Number.isFinite(targetId) || sourceId === targetId) {
    return { error: 'Please select two different people to merge.' };
  }

  const [{ data: source }, { data: target }, sourceUnitsRes] = await Promise.all([
    supabase
      .from('lecturers')
      .select('id, name, email, lecturer_faculty_join(faculty_id)')
      .eq('id', sourceId)
      .single(),
    supabase.from('lecturers').select('id, name, email').eq('id', targetId).single(),
    supabase
      .from('lecturer_unit_join')
      .select('university_unit_id')
      .eq('lecturer_id', sourceId),
  ]);

  if (!source || !target) {
    return { error: 'Could not find both records.' };
  }

  // 1. Reassign any projects from source -> target
  const { data: movedRows, error: moveError } = await supabase
    .from('projects')
    .update({ lecturer_id: targetId })
    .eq('lecturer_id', sourceId)
    .select('id');

  if (moveError) {
    console.error('Error reassigning projects during merge:', moveError);
    return { error: `Failed to reassign projects: ${moveError.message}` };
  }

  // 2. Union faculty links onto target
  const sourceFacultyIds = ((source.lecturer_faculty_join ?? []) as { faculty_id: number }[])
    .map(j => j.faculty_id)
    .filter(n => Number.isFinite(n));

  if (sourceFacultyIds.length > 0) {
    const { error: joinError } = await supabase
      .from('lecturer_faculty_join')
      .upsert(
        sourceFacultyIds.map(faculty_id => ({ lecturer_id: targetId, faculty_id })),
        { onConflict: 'lecturer_id,faculty_id', ignoreDuplicates: true },
      );
    if (joinError) {
      console.error('Error copying faculty links during merge:', joinError);
      return { error: `Projects moved, but failed to copy faculty links: ${joinError.message}` };
    }
  }

  // 3. Union university unit links onto target (if table exists)
  if (!sourceUnitsRes.error && sourceUnitsRes.data && sourceUnitsRes.data.length > 0) {
    const sourceUnitIds = sourceUnitsRes.data
      .map(j => j.university_unit_id)
      .filter(n => Number.isFinite(n));
    if (sourceUnitIds.length > 0) {
      const { error: unitJoinError } = await supabase
        .from('lecturer_unit_join')
        .upsert(
          sourceUnitIds.map(university_unit_id => ({
            lecturer_id: targetId,
            university_unit_id,
          })),
          { onConflict: 'lecturer_id,university_unit_id', ignoreDuplicates: true },
        );
      if (unitJoinError && unitJoinError.code !== '42P01') {
        console.error('Error copying unit links during merge:', unitJoinError);
      }
    }
  }

  const sourceEmail = cleanEmail(source.email);
  const targetEmail = cleanEmail(target.email);

  // 4. Delete source record (now guaranteed to have 0 projects)
  const { error: deleteError } = await supabase.from('lecturers').delete().eq('id', sourceId);
  if (deleteError) {
    console.error('Error deleting merged source record:', deleteError);
    return { error: `Projects moved, but failed to remove duplicate: ${deleteError.message}` };
  }

  // 5. Preserve email if target didn't have one
  if (!targetEmail && sourceEmail) {
    await supabase.from('lecturers').update({ email: sourceEmail }).eq('id', targetId);
  }

  revalidatePath('/admin/lecturers');
  revalidatePath('/projects/new');
  revalidatePath('/');
  revalidatePath('/analytics');
  revalidatePath('/reports');

  return { error: null, movedProjects: movedRows?.length ?? 0 };
}
