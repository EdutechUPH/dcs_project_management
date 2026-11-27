// src/app/admin/prodi/page.tsx
import { redirect } from 'next/navigation';

// Study Programs now live inside the unified Faculties & Programs tree (`/admin/faculties`).
export default function ProdiRedirectPage() {
  redirect('/admin/faculties');
}
