// src/app/admin/design-types/page.tsx
import Link from 'next/link';
import { ArrowLeft, Palette, Plus } from 'lucide-react';
import { createClient } from '@/lib/supabase/server';
import { FormSectionCard, TYPE } from '@/components/projects/FormPrimitives';
import { AddDesignTypeForm } from './AddDesignTypeForm';
import { DesignTypeRow } from './DesignTypeRow';

export const revalidate = 0;

export default async function DesignTypesPage() {
  const supabase = await createClient();

  const [designTypesRes, deliverablesRes, projectsRes] = await Promise.all([
    supabase.from('design_types').select('id, name').order('name'),
    supabase.from('project_deliverables').select('project_id, deliverable_type'),
    supabase.from('projects').select('id, design_types'),
  ]);

  const migrationMissing = designTypesRes.error?.code === '42P01';
  const designTypes = designTypesRes.data ?? [];

  // Count usage from actual project_deliverables first, falling back to legacy projects.design_types
  const usageCounts = new Map<string, number>();
  const projectsWithDeliverables = new Set<number>();
  if (!deliverablesRes.error && deliverablesRes.data) {
    for (const d of deliverablesRes.data) {
      if (typeof d.project_id === 'number') projectsWithDeliverables.add(d.project_id);
      const key = String(d.deliverable_type ?? '').trim().toLowerCase();
      if (key) usageCounts.set(key, (usageCounts.get(key) ?? 0) + 1);
    }
  }
  if (!projectsRes.error) {
    for (const p of projectsRes.data ?? []) {
      if (projectsWithDeliverables.has(p.id)) continue;
      if (Array.isArray(p.design_types)) {
        for (const t of p.design_types) {
          const key = String(t).trim().toLowerCase();
          if (key) usageCounts.set(key, (usageCounts.get(key) ?? 0) + 1);
        }
      }
    }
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
        <h1 className={`mt-2 ${TYPE.pageTitle}`}>Graphic Design Types</h1>
      </div>

      {migrationMissing ? (
        <div className="rounded-2xl border border-amber-200 bg-amber-50 p-5 text-sm text-amber-900 shadow-2xs">
          <p className="font-semibold">Database table not created yet</p>
          <p className="mt-1 text-amber-800">
            Run{' '}
            <code className="rounded bg-amber-100 px-1.5 py-0.5 font-mono text-xs">
              db_schema_design_types.sql
            </code>{' '}
            in the Supabase SQL Editor to enable admin-editable Graphic Design subcategories. Until
            then, the form uses the built-in starter list.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
          <div className="lg:col-span-7">
            <FormSectionCard
              icon={<Palette className="h-4.5 w-4.5" />}
              title="Current Design Types"
              description="Available as multi-select chips whenever Graphic Design is active."
              accent="violet"
              badge={`${designTypes.length} total`}
              compact
            >
              {designTypes.length === 0 ? (
                <div className="rounded-xl border-2 border-dashed border-slate-200 bg-slate-50/70 px-4 py-8 text-center text-sm text-slate-500">
                  No graphic design types yet. Add one on the right.
                </div>
              ) : (
                <ul className="divide-y divide-slate-200/80 overflow-hidden rounded-xl border border-slate-200/90 bg-white">
                  {designTypes.map(item => (
                    <DesignTypeRow
                      key={item.id}
                      item={item}
                      usageCount={usageCounts.get(item.name.trim().toLowerCase()) ?? 0}
                    />
                  ))}
                </ul>
              )}
            </FormSectionCard>
          </div>

          <div className="lg:sticky lg:top-20 lg:col-span-5">
            <FormSectionCard
              icon={<Plus className="h-4.5 w-4.5" />}
              title="Add New Design Type"
              description="Renaming or deleting an option never alters past projects."
              accent="brand"
              compact
            >
              <AddDesignTypeForm />
            </FormSectionCard>
          </div>
        </div>
      )}
    </div>
  );
}
