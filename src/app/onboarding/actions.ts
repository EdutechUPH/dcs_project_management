// src/app/onboarding/actions.ts
'use server';

import { createClient } from '@/lib/supabase/server';
import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';

type FormState = {
  message: string;
};

export async function completeProfile(
  _prevState: FormState,
  formData: FormData,
): Promise<FormState> {
  const supabase = await createClient();

  const {
    data: { user },
    error: userErr,
  } = await supabase.auth.getUser();

  if (userErr) {
    console.error('getUser error:', userErr);
  }
  if (!user) {
    return { message: 'Session expired. Please sign in again.' };
  }

  const fullName = ((formData.get('full_name') as string | null) ?? '').trim();

  if (!fullName) {
    return { message: 'Please enter your full name.' };
  }

  // Update profile with name only. Role stays NULL until an Admin approves & assigns it.
  const { data: updated, error: updateErr } = await supabase
    .from('profiles')
    .update({ full_name: fullName })
    .eq('id', user.id)
    .select('id, role')
    .maybeSingle();

  if (updateErr) {
    console.error('Error updating profile:', updateErr);
    return { message: 'Could not save your profile. Please try again.' };
  }

  // Fallback if the auth.users trigger didn't create a profile row yet
  if (!updated) {
    const { error: insertErr } = await supabase
      .from('profiles')
      .insert({ id: user.id, full_name: fullName, role: null });
    if (insertErr) {
      console.error('Error inserting profile:', insertErr);
      return { message: 'Could not create your profile. Please contact an administrator.' };
    }
  }

  revalidatePath('/', 'layout');
  redirect(updated?.role ? '/' : '/pending-approval');
}
