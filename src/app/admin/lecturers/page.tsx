// src/app/admin/lecturers/page.tsx
import Link from 'next/link';
import { AlertTriangle, ArrowLeft } from 'lucide-react';
import { createClient } from '@/lib/supabase/server';
import { cleanText, findDuplicateLecturerGroups } from '@/lib/normalize';
import { TYPE } from '@/components/projects/FormPrimitives';
import LecturerList, { type AdminLecturerRow } from './LecturerList';
import AddLecturerForm from './AddLecturerForm';
import { deleteLecturer, updateLecturer } from './actions';

export const revalidate = 0;

export default async function LecturersPage() {
  const supabase = await createClient();

  const [
    { data: { user } },
    lecturersWithUnits,
    { data: faculties },
    unitsRes,
  ] = await Promise.all([
    supabase.auth.getUser(),
    supabase
      .from('lecturers')
      .select(
        '*, lecturer_faculty_join(faculties(id, name)), lecturer_unit_join(university_units(id, name)), projects(course_name)',
      )
      .order('name', { ascending: true }),
    supabase.from('faculties').select('id, name').order('name'),
    supabase.from('university_units').select('id, name').order('name'),
  ]);

  // Graceful fallback if `db_schema_lecturer_units.sql` hasn't been applied yet
  const lecturersRes = lecturersWithUnits.error
    ? await supabase
        .from('lecturers')
        .select('*, lecturer_faculty_join(faculties(id, name)), projects(course_name)')
        .order('name', { ascending: true })
    : lecturersWithUnits;

  const { data: lecturers, error } = lecturersRes;
  if (error) {
    return (
      <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
        Error: {error.message}
      </div>
    );
  }

  const { data: currentProfile } = user
    ? await supabase.from('profiles').select('role').eq('id', user.id).single()
    : { data: null };
  const isAdmin = currentProfile?.role === 'Admin';

  const sortedLecturers = ([...(lecturers ?? [])] as AdminLecturerRow[]).sort((a, b) =>
    cleanText(a.name).localeCompare(cleanText(b.name)),
  );
  const activeLecturers = sortedLecturers.filter(l => l.is_active !== false);
  const duplicateGroups = findDuplicateLecturerGroups(activeLecturers);
  const duplicateIds = Array.from(
    new Set(duplicateGroups.flatMap(g => g.items.map(i => i.id))),
  );

  const units = !unitsRes.error && unitsRes.data ? unitsRes.data : [];
  const unitsAvailable = !lecturersWithUnits.error && !unitsRes.error;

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
        <h1 className={`mt-2 ${TYPE.pageTitle}`}>Lecturers &amp; Contacts</h1>
        <p className={`mt-1 ${TYPE.pageSubtitle}`}>
          Unified directory of faculty lecturers and university unit contacts. One person can
          belong to both faculties and UPH units.
        </p>
      </div>

      <AddLecturerForm />

      {duplicateGroups.length > 0 && (
        <div className="rounded-2xl border border-amber-300 bg-amber-50/90 p-4 text-sm text-amber-950 shadow-2xs">
          <div className="flex items-start gap-3">
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
            <div className="space-y-1.5">
              <p className="font-semibold">
                {duplicateGroups.length} potential duplicate{' '}
                {duplicateGroups.length === 1 ? 'group' : 'groups'} detected
              </p>
              <p className="text-xs text-amber-900">
                {isAdmin
                  ? 'Switch to the "Duplicates" tab below and use "Merge" to safely combine records without losing any projects or links.'
                  : 'Ask an Admin to merge duplicate records so project pickers stay unambiguous.'}
              </p>
              <ul className="list-disc space-y-1 pl-5 text-xs text-amber-900">
                {duplicateGroups.map((group, idx) => (
                  <li key={idx}>
                    <span className="font-medium">{group.reason}:</span>{' '}
                    {group.items
                      .map(
                        item =>
                          `${cleanText(item.name)} (${item.email || 'no email'}, ${
                            item.projects?.length ?? 0
                          } proj)`,
                      )
                      .join(' · ')}
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      )}

      <LecturerList
        allLecturers={sortedLecturers}
        duplicateIds={duplicateIds}
        faculties={faculties ?? []}
        units={units}
        unitsAvailable={unitsAvailable}
        isAdmin={isAdmin}
        deleteLecturer={deleteLecturer}
        updateLecturer={updateLecturer}
      />
    </div>
  );
}
