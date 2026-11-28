// src/app/projects/new/page.tsx
import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import { createClient } from '@/lib/supabase/server';
import { getYearScope } from '@/lib/academic-year';
import {
  DEFAULT_DESIGN_TYPES,
  DEFAULT_UNIVERSITY_UNITS,
  sortDesignTypes,
} from '@/lib/project-categories';
import { cleanEmail, cleanText } from '@/lib/normalize';
import { type LecturerDirectoryItem } from '@/lib/types';
import ProjectRequestForm, { type TermOption } from './ProjectRequestForm';
import { TYPE } from '@/components/projects/FormPrimitives';

export const revalidate = 0;

export default async function NewProjectPage() {
  const supabase = await createClient();

  const [
    { data: { user } },
    yearScope,
    { data: faculties },
    { data: prodi },
    profilesRes,
    designTypesRes,
    universityUnitsRes,
    lecturersRes,
  ] = await Promise.all([
    supabase.auth.getUser(),
    getYearScope(supabase),
    supabase.from('faculties').select('id, name').order('name'),
    supabase.from('prodi').select('id, name, faculty_id').order('name'),
    supabase
      .from('profiles')
      .select('id, full_name, role, default_project_role, is_active')
      .order('full_name'),
    supabase.from('design_types').select('id, name').order('name'),
    supabase.from('university_units').select('id, name').order('name'),
    supabase
      .from('lecturers')
      .select(
        'id, name, email, is_active, lecturer_faculty_join(faculty_id, faculties(name, short_name)), lecturer_unit_join(university_unit_id, university_units(name))',
      )
      .order('name'),
  ]);

  const designTypes: string[] =
    designTypesRes.error || !designTypesRes.data || designTypesRes.data.length === 0
      ? [...DEFAULT_DESIGN_TYPES]
      : sortDesignTypes(designTypesRes.data.map(d => d.name));

  const universityUnitOptions: { id: number; name: string }[] =
    !universityUnitsRes.error && universityUnitsRes.data ? universityUnitsRes.data : [];

  const universityUnits: string[] =
    universityUnitOptions.length > 0
      ? universityUnitOptions.map(u => u.name)
      : [...DEFAULT_UNIVERSITY_UNITS];

  type RawLecturerRow = {
    id: number;
    name: string;
    email: string | null;
    is_active?: boolean | null;
    lecturer_faculty_join?: {
      faculty_id: number;
      faculties: { name: string; short_name?: string | null } | null;
    }[] | null;
    lecturer_unit_join?: {
      university_unit_id: number;
      university_units: { name: string } | null;
    }[] | null;
  };
  const rawLecturers: RawLecturerRow[] = lecturersRes.error
    ? (await (async () => {
        const withActive = await supabase
          .from('lecturers')
          .select('id, name, email, is_active, lecturer_faculty_join(faculty_id, faculties(name, short_name))')
          .order('name');
        if (!withActive.error) {
          return (withActive.data as unknown as RawLecturerRow[] | null) ?? [];
        }
        const basic = await supabase
          .from('lecturers')
          .select('id, name, email, lecturer_faculty_join(faculty_id, faculties(name, short_name))')
          .order('name');
        return (basic.data as unknown as RawLecturerRow[] | null) ?? [];
      })())
    : ((lecturersRes.data ?? []) as unknown as RawLecturerRow[]);

  // Only active lecturers/contacts appear in `/projects/new` pickers (archived records remain on past projects)
  const allLecturers: LecturerDirectoryItem[] = rawLecturers
    .filter(row => row.is_active !== false)
    .map(row => {
      const facultyJoins = row.lecturer_faculty_join ?? [];
      const unitJoins = row.lecturer_unit_join ?? [];
      return {
        id: row.id,
        name: cleanText(row.name),
        email: cleanEmail(row.email),
        is_active: row.is_active ?? true,
        faculty_ids: facultyJoins.map(j => j.faculty_id).filter(n => Number.isFinite(n)),
        faculty_names: facultyJoins
          .map(j => j.faculties?.short_name || j.faculties?.name)
          .filter((s): s is string => Boolean(s)),
        unit_ids: unitJoins.map(j => j.university_unit_id).filter(n => Number.isFinite(n)),
        unit_names: unitJoins
          .map(j => j.university_units?.name)
          .filter((s): s is string => Boolean(s)),
      };
    });

  // Graceful fallback if `default_project_role` or `is_active` migration hasn't been applied yet (code 42703)
  const rawProfiles =
    profilesRes.error?.code === '42703'
      ? (
          await supabase
            .from('profiles')
            .select('id, full_name, role')
            .order('full_name')
        ).data?.map(p => ({ ...p, default_project_role: null, is_active: true })) ?? []
      : profilesRes.data ?? [];

  // Only active staff appear in `/projects/new` team pickers and sole-specialist auto-tagging
  const profiles = rawProfiles.filter(p => p.is_active !== false);

  // If the signed-in user is an Instructional Designer, pre-fill them in Team Members
  // as the project's Instructional Designer (editable/removable before submitting).
  const currentProfile = user ? (profiles ?? []).find(p => p.id === user.id) : null;
  const initialAssignments =
    currentProfile?.role === 'Instructional Designer'
      ? [{ profileId: currentProfile.id, role: 'Instructional Designer' }]
      : [];

  // Fall back to a direct terms query only if academic_years migration hasn't been run.
  const rawTerms = yearScope.terms.length > 0
    ? yearScope.terms
    : (await supabase.from('terms').select('id, name').order('name')).data?.map(t => ({
        ...t,
        academic_year_id: null,
      })) ?? [];

  const yearById = new Map(yearScope.years.map(y => [y.id, y]));
  const terms: TermOption[] = rawTerms
    .map(term => {
      const year = term.academic_year_id != null ? yearById.get(term.academic_year_id) : undefined;
      return {
        id: term.id,
        name: term.name,
        yearName: year?.name ?? null,
        isActiveYear: Boolean(year?.is_active),
        yearOrder: year ? (year.is_active ? -1 : 1000 - Number(year.code)) : 9999,
      };
    })
    .sort((a, b) => a.yearOrder - b.yearOrder || a.name.localeCompare(b.name));

  // Default active term so non-course projects (Video Chapel, Podcast, etc.) land in the
  // active academic year automatically for workload & term KPI reports.
  const defaultTermId = terms.find(t => t.isActiveYear)?.id ?? terms[0]?.id ?? null;

  return (
    <div className="min-h-full bg-slate-100/90">
      <div className="mx-auto w-full max-w-[1440px] px-5 py-6 sm:px-10 sm:py-8">
        <div className="mb-7 border-b border-slate-200/90 pb-6">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-500 transition-colors hover:text-slate-900"
          >
            <ArrowLeft className="h-4 w-4" />
            Back to Projects
          </Link>
          <div className="mt-3 flex flex-wrap items-end justify-between gap-4">
            <div>
              <h1 className={TYPE.pageTitle}>New Project Request</h1>
              <p className={`mt-1.5 ${TYPE.pageSubtitle}`}>
                Choose the project category and services, list videos if applicable, and assign team members.
              </p>
            </div>
            {yearScope.active && (
              <span className="inline-flex items-center gap-2 rounded-full border border-[var(--brand-border)] bg-[var(--brand-soft)] px-3.5 py-1.5 text-sm font-semibold text-[color:var(--brand-ink)] shadow-2xs">
                <span className="h-2 w-2 rounded-full bg-[var(--brand)]" aria-hidden />
                Active year: {yearScope.active.name}
              </span>
            )}
          </div>
        </div>

        <ProjectRequestForm
          terms={terms}
          defaultTermId={defaultTermId}
          faculties={faculties ?? []}
          prodi={prodi ?? []}
          lecturers={allLecturers}
          profiles={profiles ?? []}
          designTypes={designTypes}
          universityUnits={universityUnits}
          universityUnitOptions={universityUnitOptions}
          initialAssignments={initialAssignments}
        />
      </div>
    </div>
  );
}
