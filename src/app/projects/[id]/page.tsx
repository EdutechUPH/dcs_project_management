// src/app/projects/[id]/page.tsx
import { createClient } from '@/lib/supabase/server';
import { notFound } from 'next/navigation';
import Link from 'next/link';
import EditProjectDetails from './EditProjectDetails';
import VideoList from './VideoList';
import AssignedTeam from './AssignedTeam';
import FeedbackManager from './FeedbackManager';
import { type Project as ProjectType } from '@/lib/types';

export const revalidate = 0;

export default async function ProjectDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const supabase = await createClient();
  const { id } = await params;
  const projectId = id;

  if (!projectId || projectId === 'undefined' || isNaN(Number(projectId))) {
    console.error("Invalid Project ID:", projectId);
    notFound();
  }

  const projectPromise = supabase
    .from('projects')
    .select(`
      *, 
      lecturers(name), 
      terms(name), 
      prodi(name, faculties(name)), 
      videos(*), 
      project_assignments(*, profiles(*)), 
      feedback_submission(*)
    `)
    .eq('id', projectId)
    .order('created_at', { foreignTable: 'videos', ascending: true })
    .single();

  const profilesPromise = supabase.from('profiles').select('*').order('full_name');
  const termsPromise = supabase.from('terms').select('*');
  const facultiesPromise = supabase.from('faculties').select('*');
  const prodiPromise = supabase.from('prodi').select('*');

  // Only active projects contribute to active-video counts in the assignment dropdown,
  // avoiding a full historical scan of completed/parked projects and a duplicate profiles query.
  const activeWorkloadPromise = supabase
    .from('projects')
    .select('status, project_assignments(profile_id), videos(status)')
    .or('status.is.null,status.not.in.(Done,Pending,Cancelled)');

  const [
    { data: { user } },
    { data: project, error },
    { data: profiles },
    { data: terms },
    { data: faculties },
    { data: prodi },
    { data: activeProjectsData },
  ] = await Promise.all([
    supabase.auth.getUser(),
    projectPromise,
    profilesPromise,
    termsPromise,
    facultiesPromise,
    prodiPromise,
    activeWorkloadPromise,
  ]);

  const userProfile = user ? profiles?.find((p) => p.id === user.id) ?? null : null;

  const activeVideosByProfile = new Map<string, number>();
  for (const proj of (activeProjectsData ?? []) as {
    status: string | null;
    project_assignments: { profile_id: string }[] | null;
    videos: { status: string }[] | null;
  }[]) {
    if (['Done', 'Pending', 'Cancelled'].includes(proj.status || 'Active')) continue;
    const activeVideos = (proj.videos ?? []).filter((v) => v.status !== 'Done').length;
    if (activeVideos === 0) continue;
    for (const assignment of proj.project_assignments ?? []) {
      activeVideosByProfile.set(
        assignment.profile_id,
        (activeVideosByProfile.get(assignment.profile_id) ?? 0) + activeVideos,
      );
    }
  }

  const workloadData = (profiles ?? []).map((p) => ({
    member_name: p.full_name,
    active_videos: activeVideosByProfile.get(p.id) ?? 0,
  }));

  if (error || !project) {
    console.error("Error fetching project details:", error);
    notFound();
  }

  const masterLists = {
    terms: terms || [],
    faculties: faculties || [],
    prodi: prodi || []
  };
  const feedbackSubmission = project.feedback_submission || null;

  return (
    <div className="p-8 max-w-7xl mx-auto">
      <div className="mb-6">
        <Link href="/" className="text-sm text-gray-600 hover:underline">← Back to Dashboard</Link>
        <h1 className="text-4xl font-bold mt-2">{project.course_name}</h1>
        <p className="text-lg text-gray-500">A project for {project.lecturers?.name}</p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        <div className="lg:col-span-2 space-y-8">
          <div className="p-6 border border-gray-200 rounded-xl bg-white shadow-md hover:shadow-lg transition-shadow">
            <EditProjectDetails
              project={project as ProjectType}
              masterLists={masterLists}
              userRole={userProfile?.role || ''}
            />
          </div>
          <VideoList
            videos={project.videos}
            projectId={project.id}
            profiles={profiles || []}
            assignments={project.project_assignments || []}
          />
        </div>

        <div className="lg:col-span-1 space-y-8">
          <AssignedTeam
            projectId={project.id}
            assignments={project.project_assignments}
            profiles={profiles || []}
            workloadData={workloadData || []}
            videos={project.videos || []}
          />
          <FeedbackManager projectId={project.id} feedbackSubmission={feedbackSubmission} videos={project.videos} />


          {/* Feedback consolidated in FeedbackManager */}
        </div>
      </div>
    </div>
  );
}