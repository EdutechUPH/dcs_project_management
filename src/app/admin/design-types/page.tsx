import Link from 'next/link';
import { createClient } from '@/lib/supabase/server';
import { AddDesignTypeForm } from './AddDesignTypeForm';
import { DesignTypeRow } from './DesignTypeRow';

export const revalidate = 0;

export default async function DesignTypesPage() {
  const supabase = await createClient();
  const { data: designTypes, error } = await supabase
    .from('design_types')
    .select('id, name')
    .order('name');

  const migrationMissing = error?.code === '42P01';

  return (
    <div className="mx-auto max-w-4xl p-8">
      <div className="mb-8">
        <Link href="/admin" className="text-sm text-gray-500 hover:text-gray-800">
          ← Back to Admin
        </Link>
        <h1 className="mt-2 text-3xl font-bold">Graphic Design Types</h1>
        <p className="mt-1 text-sm text-gray-500">
          Manage the subcategories shown on the Graphic Design card (Poster, Flyer, Newsletter, etc.).
        </p>
      </div>

      {migrationMissing ? (
        <div className="rounded-lg border border-amber-200 bg-amber-50 p-5 text-sm text-amber-900">
          <p className="font-semibold">Database table not created yet</p>
          <p className="mt-1 text-amber-800">
            Run <code className="rounded bg-amber-100 px-1.5 py-0.5 font-mono text-xs">db_schema_design_types.sql</code> in the Supabase SQL Editor to enable admin-editable Graphic Design subcategories. Until then, the form uses the built-in starter list.
          </p>
        </div>
      ) : (
        <div className="grid gap-8 md:grid-cols-2">
          <div className="overflow-hidden rounded-lg border bg-white shadow-sm">
            <div className="border-b bg-gray-50 px-4 py-3">
              <h3 className="font-semibold text-gray-700">
                Current Design Types ({designTypes?.length ?? 0})
              </h3>
            </div>
            <ul className="divide-y divide-gray-100">
              {(designTypes ?? []).map(item => (
                <DesignTypeRow key={item.id} item={item} />
              ))}
              {(!designTypes || designTypes.length === 0) && (
                <li className="p-6 text-center text-sm italic text-gray-400">
                  No graphic design types yet. Add one on the right.
                </li>
              )}
            </ul>
          </div>

          <div className="sticky top-8 h-fit rounded-lg border bg-white p-6 shadow-sm">
            <h3 className="mb-4 font-semibold text-gray-800">Add New Design Type</h3>
            <AddDesignTypeForm />
            <p className="mt-3 text-xs text-gray-500">
              Renaming or deleting an option here updates future project requests without altering past projects.
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
