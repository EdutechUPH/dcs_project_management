import Link from 'next/link';
import { createClient } from '@/lib/supabase/server';
import { AddUniversityUnitForm } from './AddUniversityUnitForm';
import { UniversityUnitRow } from './UniversityUnitRow';

export const revalidate = 0;

export default async function UniversityUnitsPage() {
  const supabase = await createClient();
  const { data: units, error } = await supabase
    .from('university_units')
    .select('id, name')
    .order('name');

  const migrationMissing = error?.code === '42P01';

  return (
    <div className="mx-auto max-w-4xl p-8">
      <div className="mb-8">
        <Link href="/admin" className="text-sm text-gray-500 hover:text-gray-800">
          ← Back to Admin
        </Link>
        <h1 className="mt-2 text-3xl font-bold">University Units</h1>
        <p className="mt-1 text-sm text-gray-500">
          Manage non-faculty UPH departments and offices (Library, Registrar Office, Chapel Department, etc.) separately from Academic Faculties.
        </p>
      </div>

      {migrationMissing ? (
        <div className="rounded-lg border border-amber-200 bg-amber-50 p-5 text-sm text-amber-900">
          <p className="font-semibold">Database table not created yet</p>
          <p className="mt-1 text-amber-800">
            Run{' '}
            <code className="rounded bg-amber-100 px-1.5 py-0.5 font-mono text-xs">
              db_schema_university_units.sql
            </code>{' '}
            in the Supabase SQL Editor to enable admin-editable University Units. Until then, the form uses the built-in starter list.
          </p>
        </div>
      ) : (
        <div className="grid gap-8 md:grid-cols-2">
          <div className="overflow-hidden rounded-lg border bg-white shadow-sm">
            <div className="border-b bg-gray-50 px-4 py-3">
              <h3 className="font-semibold text-gray-700">
                Current Units ({units?.length ?? 0})
              </h3>
            </div>
            <ul className="divide-y divide-gray-100">
              {(units ?? []).map(item => (
                <UniversityUnitRow key={item.id} item={item} />
              ))}
              {(!units || units.length === 0) && (
                <li className="p-6 text-center text-sm italic text-gray-400">
                  No university units yet. Add one on the right.
                </li>
              )}
            </ul>
          </div>

          <div className="sticky top-8 h-fit rounded-lg border bg-white p-6 shadow-sm">
            <h3 className="mb-4 font-semibold text-gray-800">Add New Unit</h3>
            <AddUniversityUnitForm />
            <p className="mt-3 text-xs text-gray-500">
              Renaming or deleting a unit here updates future project requests without altering past projects.
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
