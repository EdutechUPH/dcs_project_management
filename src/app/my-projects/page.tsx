// src/app/my-projects/page.tsx
import { createClient } from '@/lib/supabase/server';
import { redirect } from 'next/navigation';
import { type Project } from '@/lib/types';
import { DataTable } from '@/app/projects/data-table/data-table';
import { columns } from '@/app/projects/data-table/columns';

export const revalidate = 0;

export default async function MyProjectsPage() {
  const supabase = await createClient();

  const { data: { user } } = await supabase.auth.getUser();
  if (!user) {
    redirect('/login');
  }

  // 1. Get IDs of projects assigned to current user
  const { data: assignments, error: assignmentError } = await supabase
    .from('project_assignments')
    .select('project_id')
    .eq('profile_id', user.id);

  if (assignmentError) {
    console.error("My Projects assignment fetch error:", assignmentError);
    return <p>Error fetching your assignments: {assignmentError.message}</p>;
  }

  const projectIds = assignments.map(a => a.project_id);

  // 2. Fetch full project details for those IDs (skip round trip if none assigned)
  const { data: projects, error } = projectIds.length > 0
    ? await supabase
      .from('projects')
      .select(`
        *, created_at, due_date, lecturers(name), prodi(name), videos(*, profiles(full_name)), 
        project_assignments(*, profiles(full_name)), 
        feedback_submission(submitted_at)
      `)
      .in('id', projectIds)
      .order('due_date', { ascending: true })
    : { data: [], error: null };

  if (error) {
    console.error("My Projects fetch error:", error);
    return <p>Error fetching your projects: {error.message}</p>;
  }

  const isCompleted = (p: Project) => {
    const fb = Array.isArray(p.feedback_submission) ? p.feedback_submission[0] : p.feedback_submission;
    return p.status === 'Done' || !!(fb && fb.submitted_at);
  };

  const isActiveStatus = (p: Project) => {
    if (isCompleted(p)) return false;
    return !['Pending', 'Cancelled'].includes(p.status || 'Active');
  };

  const incompleteProjects = (projects as Project[])?.filter(isActiveStatus) || [];
  const completeProjects = (projects as Project[])?.filter(isCompleted) || [];

  return (
    <div className="p-8">
      <div className="flex justify-between items-center mb-6">
        <h1 className="text-3xl font-bold">My Projects</h1>
      </div>

      <div className="space-y-8">
        <section>
          <div className="flex items-center gap-2 mb-4">
            <h2 className="text-2xl font-semibold text-gray-800">My Ongoing Projects</h2>
            <span className="px-2.5 py-0.5 rounded-full bg-blue-100 text-blue-800 text-sm font-medium">
              {incompleteProjects.length}
            </span>
          </div>
          <DataTable columns={columns} data={incompleteProjects} />
        </section>

        <section>
          <div className="flex items-center gap-2 mb-4">
            <h2 className="text-2xl font-semibold text-gray-800">Completed Projects</h2>
            <span className="px-2.5 py-0.5 rounded-full bg-green-100 text-green-800 text-sm font-medium">
              {completeProjects.length}
            </span>
          </div>
          <DataTable columns={columns} data={completeProjects} />
        </section>
      </div>
    </div>
  );
}