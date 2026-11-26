'use client';

import { useState, useEffect, useTransition } from 'react';
import { updateProjectDetails, deleteProject, toggleProjectStatus } from './actions';
import { getLecturersByFaculty } from '@/app/projects/new/actions';
import SubmitButton from '@/components/SubmitButton';
import ConfirmationModal from '@/components/ConfirmationModal';
import { useActionState } from 'react';
import { type Project as ProjectType, type LecturerOption } from '@/lib/types';
import { toast } from "sonner";
import { ExternalLink } from 'lucide-react';

type MasterLists = {
  terms: { id: number; name: string }[];
  faculties: { id: number; name: string }[];
  prodi: { id: number; name: string; faculty_id: number }[];
};

type EditProjectDetailsProps = {
  project: ProjectType;
  masterLists: MasterLists;
  userRole: string;
};

const DetailItem = ({ label, value, isLink = false }: { label: string; value: string | null | undefined; isLink?: boolean }) => (
  <div>
    <dt className="text-sm font-medium text-gray-500">{label}</dt>
    <dd className="mt-1 text-lg text-gray-900 break-all">
      {isLink && value ? (
        <a href={value} target="_blank" rel="noopener noreferrer" className="text-blue-600 hover:underline flex items-center gap-1">
          {value} <ExternalLink size={14} />
        </a>
      ) : (
        value || 'N/A'
      )}
    </dd>
  </div>
);

export default function EditProjectDetails({ project, masterLists, userRole }: EditProjectDetailsProps) {
  const [isEditing, setIsEditing] = useState(false);
  const [selectedFaculty, setSelectedFaculty] = useState(project.faculty_id.toString());
  const [filteredProdi, setFilteredProdi] = useState<{ id: number; name: string }[]>([]);
  const [selectedProdi, setSelectedProdi] = useState(project.prodi_id.toString());
  const [filteredLecturers, setFilteredLecturers] = useState<LecturerOption[]>([]);
  const [isLoadingLecturers, setIsLoadingLecturers] = useState(false);
  // Separate dirty state for the edit form
  const [isDirty, setIsDirty] = useState(false);
  const [isPendingStatus, startStatusTransition] = useTransition();
  const [showConfirm, setShowConfirm] = useState(false);

  useEffect(() => {
    if (selectedFaculty) {
      setFilteredProdi(masterLists.prodi.filter(p => p.faculty_id === parseInt(selectedFaculty)));
    }
  }, [selectedFaculty, masterLists.prodi]);

  useEffect(() => {
    if (!isEditing) return;
    let cancelled = false;
    async function fetchLecturers() {
      if (selectedFaculty) {
        setIsLoadingLecturers(true);
        const lecturersData = await getLecturersByFaculty(parseInt(selectedFaculty));
        if (!cancelled) {
          setFilteredLecturers(lecturersData);
          setIsLoadingLecturers(false);
        }
      } else {
        setFilteredLecturers([]);
      }
    }
    fetchLecturers();
    return () => { cancelled = true; };
  }, [selectedFaculty, isEditing]);

  const updateDetailsWithId = updateProjectDetails.bind(null, project.id);
  const [deleteState, deleteAction] = useActionState(deleteProject, { error: null });

  const handleStatusChange = (newStatus: 'Active' | 'Done' | 'Pending' | 'Cancelled') => {
    if (newStatus === project.status) return;
    startStatusTransition(async () => {
      const result = await toggleProjectStatus(project.id, newStatus);
      if (result.error) {
        toast.error(result.error);
      } else if (result.message) {
        toast.success(result.message);
      }
    });
  };

  const handleValuesChange = () => {
    setIsDirty(true);
  };

  const handleCancel = () => {
    if (isDirty) {
      setShowConfirm(true);
    } else {
      setIsEditing(false);
    }
  };

  const resetForm = () => {
    setIsEditing(false);
    setIsDirty(false);
    setSelectedFaculty(project.faculty_id.toString());
    setSelectedProdi(project.prodi_id.toString());
  };

  if (isEditing) {
    // --- EDITING VIEW ---
    return (
      <div>
        {/* Pass onSubmit to reset editing/dirty state after successful server action? 
            Actually server action revalidates path, so form usually remounts or updates specific parts.
            For simple "Save Changes" that closes the form, we might want to handle it.
            But `useActionState` isn't used here for update (it was a direct action).
            Let's wrap update in a form action that we trust works, or upgrade to useActionState to detect success.
            The current implementation just submits and revalidates. 
            Ideally, we want to close the form on success.
        */}
        <form
          action={async (formData) => {
            await updateDetailsWithId(formData);
            setIsEditing(false);
            setIsDirty(false);
            toast.success("Project details saved");
          }}
        >
          <div className="flex justify-between items-center mb-4">
            <h2 className="text-xl font-semibold">Edit Details</h2>
            {isDirty && <span className="text-xs text-amber-600 font-medium mr-auto ml-4">Unsaved changes</span>}
            <div className="flex items-center gap-2">
              {/* Status Select in Edit Mode */}
              <div className="flex items-center gap-1.5">
                <label className="text-xs font-medium text-gray-500 whitespace-nowrap">Project Status</label>
                <select
                  value={project.status || 'Active'}
                  onChange={(e) => handleStatusChange(e.target.value as 'Active' | 'Done' | 'Pending' | 'Cancelled')}
                  disabled={isPendingStatus}
                  className={`px-3 py-1.5 rounded-md text-sm font-medium transition-colors border outline-none
                    ${project.status === 'Done' ? 'bg-green-50 text-green-700 border-green-200 focus:border-green-400'
                    : project.status === 'Pending' ? 'bg-orange-50 text-orange-700 border-orange-200 focus:border-orange-400'
                    : project.status === 'Cancelled' ? 'bg-red-50 text-red-700 border-red-200 focus:border-red-400'
                    : 'bg-white text-gray-700 border-gray-300 focus:border-blue-400'
                  }`}
                >
                  <option value="Active">Active</option>
                  <option value="Pending">Pending</option>
                  <option value="Done">Done</option>
                  <option value="Cancelled">Cancelled</option>
                </select>
              </div>
            </div>
          </div>

          <dl className="grid grid-cols-1 md:grid-cols-2 gap-x-8 gap-y-6">
            <div className="md:col-span-2">
              <label htmlFor="course_name" className="text-sm font-medium text-gray-500">Course Name</label>
              <input type="text" name="course_name" id="course_name" defaultValue={project.course_name} onChange={handleValuesChange} required className="mt-1 block w-full rounded-md border-gray-300 shadow-sm p-2" />
            </div>
            <div>
              <label htmlFor="due_date" className="text-sm font-medium text-gray-500">Due Date</label>
              <input type="date" name="due_date" id="due_date" defaultValue={project.due_date?.split('T')[0]} onChange={handleValuesChange} required className="mt-1 block w-full rounded-md border-gray-300 shadow-sm p-2" />
            </div>
            <div>
              <label htmlFor="term_id" className="text-sm font-medium text-gray-500">Term</label>
              <select name="term_id" id="term_id" defaultValue={project.term_id} onChange={handleValuesChange} required className="mt-1 block w-full rounded-md border-gray-300 shadow-sm p-2">
                {masterLists.terms.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
              </select>
            </div>
            <div className="md:col-span-2">
              <label htmlFor="project_folder_url" className="text-sm font-medium text-gray-500">Project Folder Link</label>
              <input
                type="text"
                name="project_folder_url"
                id="project_folder_url"
                defaultValue={project.project_folder_url || ''}
                onChange={handleValuesChange}
                className="mt-1 block w-full rounded-md border-gray-300 shadow-sm p-2"
                placeholder="https://..."
              />
            </div>
            <div>
              <label htmlFor="faculty_id" className="text-sm font-medium text-gray-500">Faculty</label>
              <select
                name="faculty_id"
                id="faculty_id"
                value={selectedFaculty}
                onChange={(e) => { setSelectedFaculty(e.target.value); handleValuesChange(); }}
                required
                className="mt-1 block w-full rounded-md border-gray-300 shadow-sm p-2"
              >
                {masterLists.faculties.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
              </select>
            </div>
            <div>
              <label htmlFor="prodi_id" className="text-sm font-medium text-gray-500">Study Program</label>
              <select
                name="prodi_id"
                id="prodi_id"
                value={selectedProdi}
                onChange={(e) => { setSelectedProdi(e.target.value); handleValuesChange(); }}
                required
                className="mt-1 block w-full rounded-md border-gray-300 shadow-sm p-2"
              >
                <option value="">Select a Program</option>
                {filteredProdi.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
              </select>
            </div>
            <div>
              <label htmlFor="lecturer_id" className="text-sm font-medium text-gray-500">Lecturer</label>
              <select name="lecturer_id" id="lecturer_id" defaultValue={project.lecturer_id} onChange={handleValuesChange} required className="mt-1 block w-full rounded-md border-gray-300 shadow-sm p-2">
                {isLoadingLecturers ? <option>Loading...</option> : filteredLecturers.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
              </select>
            </div>
            <div className="md:col-span-2">
              <label htmlFor="notes" className="text-sm font-medium text-gray-500">Notes</label>
              <textarea name="notes" id="notes" defaultValue={project.notes || ''} onChange={handleValuesChange} rows={4} className="mt-1 block w-full rounded-md border-gray-300 shadow-sm p-2"></textarea>
            </div>
          </dl>
          <div className="flex justify-end gap-2 mt-4">
            <button type="button" onClick={handleCancel} className="text-sm font-medium text-gray-600 px-3 py-1 border rounded-md hover:bg-gray-50">Cancel</button>
            <SubmitButton className="px-3 py-1 text-sm text-white bg-blue-600 rounded-md hover:bg-blue-700 disabled:bg-blue-400" pendingText="Saving..." disabled={!isDirty}>Save Changes</SubmitButton>
          </div>
        </form>
        {userRole === 'Admin' && (
          <div className="mt-6 pt-4 border-t border-red-200">
            <form action={deleteAction}>
              <input type="hidden" name="projectId" value={project.id} />
              <div className="flex justify-between items-center">
                <div>
                  <h3 className="font-semibold text-red-700">Danger Zone</h3>
                  <p className="text-sm text-red-600">Deleting a project is permanent and cannot be undone.</p>
                </div>
                <button
                  type="submit"
                  onClick={(e) => {
                    if (!confirm('Are you sure you want to permanently delete this entire project and all its videos?')) {
                      e.preventDefault();
                    }
                  }}
                  className="bg-red-600 text-white rounded-md shadow-sm py-2 px-4 hover:bg-red-700"
                >
                  Delete Project
                </button>
              </div>
              {deleteState?.error && <p className="text-sm text-red-500 mt-2">{deleteState.error}</p>}
            </form>
          </div>
        )}
      </div>
    );
  }

  // --- READ-ONLY VIEW ---
  return (
    <div>
      <div className="flex justify-between items-center mb-4">
        <div className="flex items-center gap-4">
          <h2 className="text-xl font-semibold">Overall Details</h2>
          {/* Status Select */}
          <div className="flex items-center gap-1.5">
            <label className="text-xs font-medium text-gray-500 whitespace-nowrap">Project Status</label>
            <select
              value={project.status || 'Active'}
              onChange={(e) => handleStatusChange(e.target.value as 'Active' | 'Done' | 'Pending' | 'Cancelled')}
              disabled={isPendingStatus}
              className={`px-3 py-1.5 rounded-md text-sm font-medium transition-colors border outline-none
                ${project.status === 'Done' ? 'bg-green-50 text-green-700 border-green-200 focus:border-green-400'
                : project.status === 'Pending' ? 'bg-orange-50 text-orange-700 border-orange-200 focus:border-orange-400'
                : project.status === 'Cancelled' ? 'bg-red-50 text-red-700 border-red-200 focus:border-red-400'
                : 'bg-white text-gray-700 border-gray-300 focus:border-blue-400'
              }`}
            >
              <option value="Active">Active</option>
              <option value="Pending">Pending</option>
              <option value="Done">Done</option>
              <option value="Cancelled">Cancelled</option>
            </select>
          </div>
        </div>
        <button onClick={() => setIsEditing(true)} className="text-sm font-medium text-blue-600 hover:underline">Edit Details</button>
      </div>
      <dl className="grid grid-cols-1 md:grid-cols-2 gap-x-8 gap-y-6">
        <DetailItem label="Request Date" value={new Date(project.created_at).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })} />
        <DetailItem label="Due Date" value={project.due_date ? new Date(`${project.due_date}T00:00:00`).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }) : 'N/A'} />
        <DetailItem label="Term" value={project.terms?.name} />
        <DetailItem label="Faculty" value={project.prodi?.faculties?.name} />
        <DetailItem label="Study Program" value={project.prodi?.name} />
        <DetailItem label="Lecturer" value={project.lecturers?.name} />
        <div className="md:col-span-2">
          <DetailItem label="Project Folder Link" value={project.project_folder_url} isLink={true} />
        </div>
        <div className="md:col-span-2">
          <DetailItem label="Notes" value={project.notes} />
        </div>
      </dl>
      <ConfirmationModal
        isOpen={showConfirm}
        onClose={() => setShowConfirm(false)}
        onConfirm={resetForm}
        title="Unsaved Changes"
        description="You have unsaved changes. Discard?"
        variant="warning"
        confirmText="Discard"
      />
    </div>
  );
}