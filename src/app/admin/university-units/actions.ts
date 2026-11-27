'use server';

import { createClient } from '@/lib/supabase/server';
import { revalidatePath } from 'next/cache';
import { cleanText } from '@/lib/normalize';

async function requireAdmin() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { supabase, error: 'Not signed in.' as string | null };

  const { data: profile } = await supabase
    .from('profiles')
    .select('role')
    .eq('id', user.id)
    .single();
  if (profile?.role !== 'Admin') {
    return { supabase, error: 'Only Admins can manage university units.' as string | null };
  }
  return { supabase, error: null as string | null };
}

export async function addUniversityUnit(formData: FormData) {
  const { supabase, error: authError } = await requireAdmin();
  if (authError) return { error: authError };

  const name = cleanText(formData.get('name') as string | null);
  if (!name) return { error: 'Please enter a unit name.' };

  const { data: existing } = await supabase
    .from('university_units')
    .select('id')
    .ilike('name', name)
    .maybeSingle();
  if (existing) return { error: `"${name}" already exists.` };

  const { error } = await supabase.from('university_units').insert({ name });
  if (error) {
    if (error.code === '23505') return { error: `"${name}" already exists.` };
    return { error: error.message };
  }

  revalidatePath('/admin/university-units');
  revalidatePath('/projects/new');
  return { success: true };
}

export async function updateUniversityUnit(id: number, name: string) {
  const { supabase, error: authError } = await requireAdmin();
  if (authError) return { error: authError };

  const trimmed = name.trim();
  if (!trimmed) return { error: 'Name cannot be empty.' };

  const { error } = await supabase
    .from('university_units')
    .update({ name: trimmed })
    .eq('id', id);
  if (error) {
    if (error.code === '23505') return { error: `"${trimmed}" already exists.` };
    return { error: error.message };
  }

  revalidatePath('/admin/university-units');
  revalidatePath('/projects/new');
  return { success: true };
}

export async function deleteUniversityUnit(id: number) {
  const { supabase, error: authError } = await requireAdmin();
  if (authError) return { error: authError };

  const { error } = await supabase.from('university_units').delete().eq('id', id);
  if (error) return { error: error.message };

  revalidatePath('/admin/university-units');
  revalidatePath('/projects/new');
  return { success: true };
}
