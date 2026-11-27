// src/app/admin/layout.tsx
import { createClient } from '@/lib/supabase/server';
import { findDuplicateLecturerGroups } from '@/lib/normalize';
import AdminSidebar from '@/components/AdminSidebar';

export default async function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const supabase = await createClient();

  const [
    { data: { user } },
    { data: profiles },
    { data: activeYear },
    lecturersRes,
  ] = await Promise.all([
    supabase.auth.getUser(),
    supabase.from('profiles').select('id, role'),
    supabase.from('academic_years').select('name').eq('is_active', true).maybeSingle(),
    supabase.from('lecturers').select('id, name, email, is_active'),
  ]);

  const userRole = profiles?.find(p => p.id === user?.id)?.role ?? null;
  const pendingUsersCount = (profiles ?? []).filter(p => !p.role).length;

  type BasicLecturer = { id: number; name: string; email: string | null; is_active?: boolean | null };
  const rawLecturers: BasicLecturer[] = lecturersRes.error
    ? ((await supabase.from('lecturers').select('id, name, email')).data ?? [])
    : ((lecturersRes.data ?? []) as BasicLecturer[]);
  const activeLecturers = rawLecturers.filter(l => l.is_active !== false);
  const duplicateContactsCount = findDuplicateLecturerGroups(activeLecturers).length;

  return (
    <div className="flex min-h-[calc(100vh-3.5rem)] flex-col bg-slate-100/90 lg:flex-row">
      <AdminSidebar
        userRole={userRole}
        activeYearName={activeYear?.name ?? null}
        pendingUsersCount={pendingUsersCount}
        duplicateContactsCount={duplicateContactsCount}
      />
      <main className="min-w-0 flex-1 px-5 py-6 sm:px-8 sm:py-8 lg:px-10">
        <div className="mx-auto w-full max-w-6xl">{children}</div>
      </main>
    </div>
  );
}
