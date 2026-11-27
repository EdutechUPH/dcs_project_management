// src/app/admin/prodi/actions.ts
'use server';

import { createClient } from '@/lib/supabase/server';
import { revalidatePath } from 'next/cache';
import { cleanText } from '@/lib/normalize';

export type ProdiActionResult = {
  error?: string;
};

export async function addProdi(formData: FormData): Promise<ProdiActionResult> {
  const supabase = await createClient();
  const name = cleanText(formData.get('name') as string | null);
  const facultyId = parseInt(String(formData.get('faculty_id') ?? ''), 10);
  if (!name || !Number.isFinite(facultyId)) {
    return { error: 'Please enter a program name and select a faculty.' };
  }

  // Prevent case-insensitive duplicates within the same faculty
  const { data: existing } = await supabase
    .from('prodi')
    .select('id, name')
    .eq('faculty_id', facultyId)
    .ilike('name', name)
    .maybeSingle();
  if (existing) {
    return { error: `"${existing.name}" already exists in this faculty.` };
  }

  const { error } = await supabase.from('prodi').insert([{ name, faculty_id: facultyId }]);
  if (error) {
    console.error('Error adding prodi:', error);
    return { error: error.message || 'Failed to add study program.' };
  }

  revalidatePath('/admin');
  revalidatePath('/admin/faculties');
  revalidatePath('/admin/prodi');
  revalidatePath('/projects/new');
  return {};
}

export async function deleteProdi(formData: FormData): Promise<ProdiActionResult> {
  const supabase = await createClient();
  const id = Number(formData.get('id'));
  if (!Number.isFinite(id)) return { error: 'Invalid program ID.' };

  const { error } = await supabase.from('prodi').delete().eq('id', id);
  if (error) {
    if (error.code === '23503') {
      return {
        error: 'Cannot delete this study program because it is linked to existing projects.',
      };
    }
    console.error('Error deleting prodi:', error);
    return { error: error.message || 'Failed to delete study program.' };
  }

  revalidatePath('/admin');
  revalidatePath('/admin/faculties');
  revalidatePath('/admin/prodi');
  revalidatePath('/projects/new');
  return {};
}

export async function updateProdi(formData: FormData): Promise<ProdiActionResult> {
  const supabase = await createClient();
  const id = Number(formData.get('id'));
  const name = cleanText(formData.get('name') as string | null);
  const facultyId = parseInt(String(formData.get('faculty_id') ?? ''), 10);
  if (!Number.isFinite(id) || !name || !Number.isFinite(facultyId)) {
    return { error: 'Please enter a valid program name and faculty.' };
  }

  const { data: existing } = await supabase
    .from('prodi')
    .select('id, name')
    .eq('faculty_id', facultyId)
    .ilike('name', name)
    .neq('id', id)
    .maybeSingle();
  if (existing) {
    return { error: `Another program named "${existing.name}" already exists in this faculty.` };
  }

  const { error } = await supabase
    .from('prodi')
    .update({ name, faculty_id: facultyId })
    .eq('id', id);
  if (error) {
    console.error('Error updating prodi:', error);
    return { error: error.message || 'Failed to update study program.' };
  }

  revalidatePath('/admin');
  revalidatePath('/admin/faculties');
  revalidatePath('/admin/prodi');
  revalidatePath('/projects/new');
  return {};
}
