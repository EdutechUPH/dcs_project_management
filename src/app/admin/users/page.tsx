// src/app/admin/users/page.tsx
import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import { createClient } from '@/lib/supabase/server';
import { type Profile } from '@/lib/types';
import { TYPE } from '@/components/projects/FormPrimitives';
import { UsersDirectory } from './UsersDirectory';

export const revalidate = 0;

export default async function AdminUsersPage() {
  const supabase = await createClient();

  const { data: profiles, error } = await supabase
    .from('profiles')
    .select('*')
    .order('full_name');

  if (error) {
    return (
      <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
        Error loading users: {error.message}
      </div>
    );
  }

  const allProfiles = (profiles ?? []) as Profile[];
  const pendingUsers = allProfiles.filter(p => !p.role);
  const activeUsers = allProfiles.filter(p => Boolean(p.role) && p.is_active !== false);
  const deactivatedUsers = allProfiles.filter(p => Boolean(p.role) && p.is_active === false);

  const specialtyCounts: Record<string, number> = {};
  for (const p of activeUsers) {
    if (p.default_project_role) {
      specialtyCounts[p.default_project_role] =
        (specialtyCounts[p.default_project_role] || 0) + 1;
    }
  }

  return (
    <div className="space-y-6">
      <div className="border-b border-slate-200/90 pb-5">
        <Link
          href="/admin"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-500 transition-colors hover:text-slate-900"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Admin
        </Link>
        <h1 className={`mt-2 ${TYPE.pageTitle}`}>Manage Users</h1>
        <p className={`mt-1 ${TYPE.pageSubtitle}`}>
          Approve new signups, manage roles, configure sole-specialist auto-tagging, or deactivate
          departed staff without affecting past KPIs.
        </p>
      </div>

      <UsersDirectory
        pendingUsers={pendingUsers}
        activeUsers={activeUsers}
        deactivatedUsers={deactivatedUsers}
        specialtyCounts={specialtyCounts}
      />
    </div>
  );
}
