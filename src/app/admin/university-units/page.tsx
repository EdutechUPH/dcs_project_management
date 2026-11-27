// src/app/admin/university-units/page.tsx
import Link from 'next/link';
import { ArrowLeft, Building2, Plus } from 'lucide-react';
import { createClient } from '@/lib/supabase/server';
import { FormSectionCard, TYPE } from '@/components/projects/FormPrimitives';
import { AddUniversityUnitForm } from './AddUniversityUnitForm';
import { UniversityUnitRow } from './UniversityUnitRow';

export const revalidate = 0;

export default async function UniversityUnitsPage() {
  const supabase = await createClient();

  const [unitsRes, unitJoinsRes, projectsRes] = await Promise.all([
    supabase.from('university_units').select('id, name').order('name'),
    supabase.from('lecturer_unit_join').select('university_unit_id'),
    supabase.from('projects').select('requester_name'),
  ]);

  const migrationMissing = unitsRes.error?.code === '42P01';
  const units = unitsRes.data ?? [];

  const contactCounts = new Map<number, number>();
  if (!unitJoinsRes.error) {
    for (const j of unitJoinsRes.data ?? []) {
      contactCounts.set(
        j.university_unit_id,
        (contactCounts.get(j.university_unit_id) ?? 0) + 1,
      );
    }
  }

  const projectCounts = new Map<string, number>();
  for (const p of projectsRes.data ?? []) {
    const key = p.requester_name?.trim().toLowerCase();
    if (key) projectCounts.set(key, (projectCounts.get(key) ?? 0) + 1);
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
        <h1 className={`mt-2 ${TYPE.pageTitle}`}>University Units</h1>
        <p className={`mt-1 ${TYPE.pageSubtitle}`}>
          Manage non-faculty UPH departments and offices (CTL, Library, Registrar, Chapel, etc.).
        </p>
      </div>

      {migrationMissing ? (
        <div className="rounded-2xl border border-amber-200 bg-amber-50 p-5 text-sm text-amber-900 shadow-2xs">
          <p className="font-semibold">Database table not created yet</p>
          <p className="mt-1 text-amber-800">
            Run{' '}
            <code className="rounded bg-amber-100 px-1.5 py-0.5 font-mono text-xs">
              db_schema_university_units.sql
            </code>{' '}
            in the Supabase SQL Editor to enable admin-editable University Units. Until then, the
            form uses the built-in starter list.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
          <div className="lg:col-span-7">
            <FormSectionCard
              icon={<Building2 className="h-4.5 w-4.5" />}
              title="Current Units"
              description="Available in non-course requests and for tagging unit contacts."
              accent="indigo"
              badge={`${units.length} total`}
              compact
            >
              {units.length === 0 ? (
                <div className="rounded-xl border-2 border-dashed border-slate-200 bg-slate-50/70 px-4 py-8 text-center text-sm text-slate-500">
                  No university units yet. Add one on the right.
                </div>
              ) : (
                <ul className="divide-y divide-slate-200/80 overflow-hidden rounded-xl border border-slate-200/90 bg-white">
                  {units.map(item => (
                    <UniversityUnitRow
                      key={item.id}
                      item={item}
                      contactCount={contactCounts.get(item.id) ?? 0}
                      projectCount={projectCounts.get(item.name.trim().toLowerCase()) ?? 0}
                    />
                  ))}
                </ul>
              )}
            </FormSectionCard>
          </div>

          <div className="lg:sticky lg:top-20 lg:col-span-5">
            <FormSectionCard
              icon={<Plus className="h-4.5 w-4.5" />}
              title="Add New Unit"
              description="Renaming or deleting a unit never alters past projects."
              accent="brand"
              compact
            >
              <AddUniversityUnitForm />
            </FormSectionCard>
          </div>
        </div>
      )}
    </div>
  );
}
