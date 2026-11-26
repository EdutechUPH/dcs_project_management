// src/app/projects/new/page.tsx
import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import { createClient } from '@/lib/supabase/server';
import { getYearScope } from '@/lib/academic-year';
import { DEFAULT_DESIGN_TYPES, DEFAULT_UNIVERSITY_UNITS } from '@/lib/project-categories';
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
  ] = await Promise.all([
    supabase.auth.getUser(),
    getYearScope(supabase),
    supabase.from('faculties').select('id, name').order('name'),
    supabase.from('prodi').select('id, name, faculty_id').order('name'),
    supabase
      .from('profiles')
      .select('id, full_name, role, default_project_role')
      .order('full_name'),
    supabase.from('design_types').select('id, name').order('name'),
    supabase.from('university_units').select('id, name').order('name'),
  ]);

  const designTypes: string[] =
    designTypesRes.error || !designTypesRes.data || designTypesRes.data.length === 0
      ? [...DEFAULT_DESIGN_TYPES]
      : designTypesRes.data.map(d => d.name);

  const universityUnits: string[] =
    universityUnitsRes.error || !universityUnitsRes.data || universityUnitsRes.data.length === 0
      ? [...DEFAULT_UNIVERSITY_UNITS]
      : universityUnitsRes.data.map(u => u.name);

  // Graceful fallback if `db_schema_default_project_role.sql` hasn't been applied yet (code 42703)
  const profiles =
    profilesRes.error?.code === '42703'
      ? (
          await supabase
            .from('profiles')
            .select('id, full_name, role')
            .order('full_name')
        ).data?.map(p => ({ ...p, default_project_role: null })) ?? []
      : profilesRes.data ?? [];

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
          profiles={profiles ?? []}
          designTypes={designTypes}
          universityUnits={universityUnits}
          initialAssignments={initialAssignments}
        />
      </div>
    </div>
  );
}
