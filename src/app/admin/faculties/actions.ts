// src/app/admin/faculties/actions.ts
'use server';

import { createClient } from '@/lib/supabase/server';
import { revalidatePath } from 'next/cache';
import { cleanText } from '@/lib/normalize';

export type FacultyActionResult = {
  error?: string;
};

export async function addFaculty(formData: FormData): Promise<FacultyActionResult> {
  const supabase = await createClient();
  const facultyName = cleanText(formData.get('name') as string | null);
  const shortName = cleanText(formData.get('short_name') as string | null);

  if (!facultyName) return { error: 'Please enter a faculty name.' };

  const { data: existing } = await supabase
    .from('faculties')
    .select('id, name')
    .ilike('name', facultyName)
    .maybeSingle();
  if (existing) {
    return { error: `A faculty named "${existing.name}" already exists.` };
  }

  const { error } = await supabase.from('faculties').insert([
    {
      name: facultyName,
      short_name: shortName || null,
    },
  ]);

  if (error) {
    console.error('Error adding faculty:', error);
    return { error: error.message || 'Failed to add faculty.' };
  }

  revalidatePath('/admin');
  revalidatePath('/admin/faculties');
  revalidatePath('/projects/new');
  return {};
}

export async function deleteFaculty(formData: FormData): Promise<FacultyActionResult> {
  const supabase = await createClient();
  const facultyId = Number(formData.get('id'));
  if (!Number.isFinite(facultyId)) return { error: 'Invalid faculty ID.' };

  const { error } = await supabase.from('faculties').delete().eq('id', facultyId);
  if (error) {
    if (error.code === '23503') {
      return {
        error:
          'Cannot delete this faculty because it still has study programs or historical projects attached.',
      };
    }
    console.error('Error deleting faculty:', error);
    return { error: error.message || 'Failed to delete faculty.' };
  }

  revalidatePath('/admin');
  revalidatePath('/admin/faculties');
  revalidatePath('/projects/new');
  return {};
}

export async function updateFaculty(formData: FormData): Promise<FacultyActionResult> {
  const supabase = await createClient();
  const facultyId = Number(formData.get('id'));
  const facultyName = cleanText(formData.get('name') as string | null);
  const shortName = cleanText(formData.get('short_name') as string | null);

  if (!Number.isFinite(facultyId) || !facultyName) {
    return { error: 'Please enter a valid faculty name.' };
  }

  const { data: existing } = await supabase
    .from('faculties')
    .select('id, name')
    .ilike('name', facultyName)
    .neq('id', facultyId)
    .maybeSingle();
  if (existing) {
    return { error: `Another faculty named "${existing.name}" already exists.` };
  }

  const { error } = await supabase
    .from('faculties')
    .update({ name: facultyName, short_name: shortName || null })
    .eq('id', facultyId);

  if (error) {
    console.error('Error updating faculty:', error);
    return { error: error.message || 'Failed to update faculty.' };
  }

  revalidatePath('/admin');
  revalidatePath('/admin/faculties');
  revalidatePath('/projects/new');
  return {};
}
