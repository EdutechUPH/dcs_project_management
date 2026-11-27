// src/app/admin/users/[id]/page.tsx
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowLeft, UserCog } from 'lucide-react';
import { createClient } from '@/lib/supabase/server';
import { FormSectionCard, TYPE } from '@/components/projects/FormPrimitives';
import { EditUserForm } from './EditUserForm';

export const revalidate = 0;

export default async function EditUserPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const supabase = await createClient();
  const { id } = await params;

  if (!id) {
    notFound();
  }

  const { data: profile, error } = await supabase
    .from('profiles')
    .select('*')
    .eq('id', id)
    .single();

  if (error || !profile) {
    console.error('Error fetching user:', error);
    notFound();
  }

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div className="border-b border-slate-200/90 pb-5">
        <Link
          href="/admin/users"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-500 transition-colors hover:text-slate-900"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Manage Users
        </Link>
        <h1 className={`mt-2 ${TYPE.pageTitle}`}>Edit User</h1>
        <p className={`mt-1 ${TYPE.pageSubtitle}`}>
          Update profile details, workspace role, and default specialty for{' '}
          <span className="font-semibold text-slate-900">{profile.full_name}</span>.
        </p>
      </div>

      <FormSectionCard
        icon={<UserCog className="h-4.5 w-4.5" />}
        title="Profile & Permissions"
        description="Changes take effect immediately across project pickers and reports."
        accent="indigo"
      >
        <EditUserForm profile={profile} />
      </FormSectionCard>
    </div>
  );
}
