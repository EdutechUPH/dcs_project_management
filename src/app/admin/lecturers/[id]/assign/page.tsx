// src/app/admin/lecturers/[id]/assign/page.tsx
import Link from 'next/link';
import { ArrowLeft, Building2, School } from 'lucide-react';
import { createClient } from '@/lib/supabase/server';
import {
  BRAND_BUTTON_CLASS,
  FormSectionCard,
  TYPE,
} from '@/components/projects/FormPrimitives';
import SubmitButton from '@/components/SubmitButton';
import { cn } from '@/lib/utils';
import { updateLecturerAssignments } from './actions';

export const revalidate = 0;

export default async function AssignAffiliationsPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const supabase = await createClient();
  const { id } = await params;
  const lecturerId = parseInt(id, 10);

  const [
    { data: lecturer },
    { data: allFaculties },
    { data: facultyAssignments },
    unitsRes,
    unitAssignmentsRes,
  ] = await Promise.all([
    supabase.from('lecturers').select('id, name, email').eq('id', lecturerId).single(),
    supabase.from('faculties').select('id, name').order('name'),
    supabase
      .from('lecturer_faculty_join')
      .select('faculty_id')
      .eq('lecturer_id', lecturerId),
    supabase.from('university_units').select('id, name').order('name'),
    supabase
      .from('lecturer_unit_join')
      .select('university_unit_id')
      .eq('lecturer_id', lecturerId),
  ]);

  const assignedFacultyIds = new Set(facultyAssignments?.map(a => a.faculty_id));
  const unitsAvailable = !unitsRes.error && !unitAssignmentsRes.error;
  const assignedUnitIds = new Set(
    (unitAssignmentsRes.data ?? []).map(a => a.university_unit_id),
  );
  const updateAssignmentsWithId = updateLecturerAssignments.bind(null, lecturerId);

  return (
    <div className="space-y-6">
      <div className="border-b border-slate-200/90 pb-5">
        <Link
          href="/admin/lecturers"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-500 transition-colors hover:text-slate-900"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Lecturers &amp; Contacts
        </Link>
        <h1 className={`mt-2 ${TYPE.pageTitle}`}>Assign Faculties &amp; University Units</h1>
        <p className={`mt-1 ${TYPE.pageSubtitle}`}>
          For <span className="font-semibold text-slate-900">{lecturer?.name}</span>
          {lecturer?.email ? ` (${lecturer.email})` : ''}. Changes apply forward only and never
          alter historical projects or feedback.
        </p>
      </div>

      <form action={updateAssignmentsWithId} className="space-y-6">
        <FormSectionCard
          icon={<School className="h-4.5 w-4.5" />}
          title="Academic Faculties"
          description="Appears in the default Lecturer dropdown for these faculties."
          accent="violet"
          badge={`${assignedFacultyIds.size} selected`}
          compact
        >
          <div className="flex flex-col gap-2">
            {(allFaculties ?? []).map(faculty => (
              <label
                key={faculty.id}
                htmlFor={`faculty-${faculty.id}`}
                className="flex cursor-pointer items-center gap-2.5 rounded-xl border border-slate-200/90 bg-slate-50/50 px-3.5 py-2.5 text-sm transition-colors hover:border-slate-300 hover:bg-white has-[:checked]:border-[var(--brand)] has-[:checked]:bg-[var(--brand-soft)]"
              >
                <input
                  id={`faculty-${faculty.id}`}
                  name="faculty_id"
                  type="checkbox"
                  value={faculty.id}
                  defaultChecked={assignedFacultyIds.has(faculty.id)}
                  className="h-4 w-4 rounded border-slate-300 accent-[var(--brand)]"
                />
                <span className="font-medium text-slate-900">{faculty.name}</span>
              </label>
            ))}
          </div>
        </FormSectionCard>

        <FormSectionCard
          icon={<Building2 className="h-4.5 w-4.5" />}
          title="University Units"
          description="Appears in the default Contact Person picker for requests from these UPH units (including internal CTL)."
          accent="indigo"
          badge={unitsAvailable ? `${assignedUnitIds.size} selected` : undefined}
          compact
        >
          {unitsAvailable ? (
            <>
              <input type="hidden" name="units_section_present" value="1" />
              <div className="flex flex-col gap-2">
                {(unitsRes.data ?? []).map(unit => (
                  <label
                    key={unit.id}
                    htmlFor={`unit-${unit.id}`}
                    className="flex cursor-pointer items-center gap-2.5 rounded-xl border border-slate-200/90 bg-slate-50/50 px-3.5 py-2.5 text-sm transition-colors hover:border-slate-300 hover:bg-white has-[:checked]:border-[var(--brand)] has-[:checked]:bg-[var(--brand-soft)]"
                  >
                    <input
                      id={`unit-${unit.id}`}
                      name="unit_id"
                      type="checkbox"
                      value={unit.id}
                      defaultChecked={assignedUnitIds.has(unit.id)}
                      className="h-4 w-4 rounded border-slate-300 accent-[var(--brand)]"
                    />
                    <span className="font-medium text-slate-900">{unit.name}</span>
                  </label>
                ))}
              </div>
            </>
          ) : (
            <p className="rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-xs text-amber-900">
              Run <code className="font-mono">db_schema_lecturer_units.sql</code> in Supabase SQL
              Editor to enable University Unit tagging.
            </p>
          )}
        </FormSectionCard>

        <div className="flex items-center justify-end gap-3">
          <Link
            href="/admin/lecturers"
            className="rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 transition-colors hover:bg-slate-50"
          >
            Cancel
          </Link>
          <SubmitButton
            className={cn(BRAND_BUTTON_CLASS, 'px-5 py-2.5 text-sm')}
            pendingText="Saving…"
          >
            Save Assignments
          </SubmitButton>
        </div>
      </form>
    </div>
  );
}
