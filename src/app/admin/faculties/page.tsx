// src/app/admin/faculties/page.tsx
import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import { createClient } from '@/lib/supabase/server';
import { TYPE } from '@/components/projects/FormPrimitives';
import { FacultyManager, type FacultyTreeItem, type NestedProdiItem } from './FacultyManager';

export const revalidate = 0;

export default async function FacultiesPage() {
  const supabase = await createClient();

  const [{ data: faculties }, { data: prodi }, { data: projects }] = await Promise.all([
    supabase.from('faculties').select('id, name, short_name').order('name'),
    supabase.from('prodi').select('id, name, faculty_id').order('name'),
    supabase.from('projects').select('faculty_id, prodi_id'),
  ]);

  const facultyProjectCounts = new Map<number, number>();
  const prodiProjectCounts = new Map<number, number>();
  for (const p of projects ?? []) {
    if (p.faculty_id != null) {
      facultyProjectCounts.set(p.faculty_id, (facultyProjectCounts.get(p.faculty_id) ?? 0) + 1);
    }
    if (p.prodi_id != null) {
      prodiProjectCounts.set(p.prodi_id, (prodiProjectCounts.get(p.prodi_id) ?? 0) + 1);
    }
  }

  const prodiByFaculty = new Map<number, NestedProdiItem[]>();
  for (const item of prodi ?? []) {
    if (item.faculty_id == null) continue;
    const list = prodiByFaculty.get(item.faculty_id) ?? [];
    list.push({
      id: item.id,
      name: item.name,
      faculty_id: item.faculty_id,
      projectCount: prodiProjectCounts.get(item.id) ?? 0,
    });
    prodiByFaculty.set(item.faculty_id, list);
  }

  const tree: FacultyTreeItem[] = (faculties ?? []).map(f => ({
    id: f.id,
    name: f.name,
    short_name: f.short_name,
    projectCount: facultyProjectCounts.get(f.id) ?? 0,
    programs: (prodiByFaculty.get(f.id) ?? []).sort((a, b) => a.name.localeCompare(b.name)),
  }));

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
        <h1 className={`mt-2 ${TYPE.pageTitle}`}>Faculties &amp; Programs</h1>
        <p className={`mt-1 ${TYPE.pageSubtitle}`}>
          Manage UPH academic faculties and their study programs (Prodi) together in one hierarchy.
        </p>
      </div>

      <FacultyManager faculties={tree} />
    </div>
  );
}
