// src/app/admin/lecturers/[id]/assign/actions.ts
'use server';

import { createClient } from '@/lib/supabase/server';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';

export async function updateLecturerAssignments(lecturerId: number, formData: FormData) {
  const supabase = await createClient();
  const facultyIds = formData
    .getAll('faculty_id')
    .map(id => parseInt(String(id), 10))
    .filter(n => Number.isFinite(n) && n > 0);
  const unitIds = formData
    .getAll('unit_id')
    .map(id => parseInt(String(id), 10))
    .filter(n => Number.isFinite(n) && n > 0);

  // 1. Update Academic Faculty memberships (forward-only; never touches past projects)
  const { error: deleteFacultyError } = await supabase
    .from('lecturer_faculty_join')
    .delete()
    .eq('lecturer_id', lecturerId);

  if (deleteFacultyError) {
    console.error('Error clearing faculty assignments:', deleteFacultyError);
    return;
  }

  if (facultyIds.length > 0) {
    const { error: insertFacultyError } = await supabase
      .from('lecturer_faculty_join')
      .insert(facultyIds.map(faculty_id => ({ lecturer_id: lecturerId, faculty_id })));

    if (insertFacultyError) {
      console.error('Error inserting faculty assignments:', insertFacultyError);
      return;
    }
  }

  // 2. Update University Unit memberships (if `db_schema_lecturer_units.sql` has been applied)
  if (formData.has('units_section_present')) {
    const { error: deleteUnitError } = await supabase
      .from('lecturer_unit_join')
      .delete()
      .eq('lecturer_id', lecturerId);

    if (deleteUnitError && deleteUnitError.code !== '42P01') {
      console.error('Error clearing unit assignments:', deleteUnitError);
      return;
    }

    if (!deleteUnitError && unitIds.length > 0) {
      const { error: insertUnitError } = await supabase
        .from('lecturer_unit_join')
        .insert(
          unitIds.map(university_unit_id => ({
            lecturer_id: lecturerId,
            university_unit_id,
          })),
        );

      if (insertUnitError && insertUnitError.code !== '42P01') {
        console.error('Error inserting unit assignments:', insertUnitError);
        return;
      }
    }
  }

  revalidatePath('/admin/lecturers');
  revalidatePath('/projects/new');
  redirect('/admin/lecturers');
}
