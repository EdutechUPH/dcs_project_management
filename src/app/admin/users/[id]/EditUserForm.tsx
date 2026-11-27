'use client';

import { useState } from 'react';
import Link from 'next/link';
import { Loader2 } from 'lucide-react';
import { type Profile } from '@/lib/types';
import { SPECIALIST_DEFAULT_ROLES } from '@/lib/project-categories';
import { updateProfile } from '../../actions';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  BRAND_BUTTON_CLASS,
  FIELD_INPUT_CLASS,
  FieldLabel,
} from '@/components/projects/FormPrimitives';
import { cn } from '@/lib/utils';

export function EditUserForm({ profile }: { profile: Profile }) {
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const handleSubmit = async (formData: FormData) => {
    setLoading(true);
    setMessage(null);

    const res = await updateProfile(profile.id, formData);
    if (res?.message) {
      setMessage(res.message);
    }
    setLoading(false);
  };

  return (
    <form action={handleSubmit} className="space-y-5">
      <div>
        <FieldLabel htmlFor="full_name" required>
          Full Name
        </FieldLabel>
        <input
          id="full_name"
          name="full_name"
          defaultValue={profile.full_name}
          required
          placeholder="e.g. John Doe"
          className={cn(FIELD_INPUT_CLASS, 'mt-1.5')}
        />
      </div>

      <div>
        <FieldLabel htmlFor="email" hint="(contact record only)">
          Email Address
        </FieldLabel>
        <input
          id="email"
          name="email"
          type="email"
          defaultValue={profile.email || ''}
          placeholder="name@uph.edu"
          className={cn(FIELD_INPUT_CLASS, 'mt-1.5')}
        />
        <p className="mt-1 text-xs text-slate-500">
          Updating this changes the profile contact record only, not their Supabase login email.
        </p>
      </div>

      <div>
        <FieldLabel htmlFor="role" required>
          Workspace Role
        </FieldLabel>
        <div className="mt-1.5">
          <Select name="role" defaultValue={profile.role}>
            <SelectTrigger id="role" className="h-11 bg-white text-[15px] font-medium">
              <SelectValue placeholder="Select a role" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="Admin">Admin</SelectItem>
              <SelectItem value="Instructional Designer">Instructional Designer</SelectItem>
              <SelectItem value="Digital Content Specialist">Digital Content Specialist</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>

      <div>
        <FieldLabel htmlFor="default_project_role" hint="(optional — auto-assign)">
          Default Specialty
        </FieldLabel>
        <div className="mt-1.5">
          <Select
            name="default_project_role"
            defaultValue={profile.default_project_role || 'none'}
          >
            <SelectTrigger
              id="default_project_role"
              className="h-11 bg-white text-[15px] font-medium"
            >
              <SelectValue placeholder="None (assign manually)" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="none">None (assign manually)</SelectItem>
              {SPECIALIST_DEFAULT_ROLES.map(role => (
                <SelectItem key={role} value={role}>
                  {role}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <p className="mt-1 text-xs text-slate-500">
          When exactly one staff member holds a specialty, they are auto-suggested on new project
          requests for matching services. If 2+ people share a specialty, no default is applied.
        </p>
      </div>

      {message && (
        <div
          className={cn(
            'rounded-xl border px-3.5 py-2.5 text-sm font-medium',
            message.toLowerCase().includes('success')
              ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
              : 'border-red-200 bg-red-50 text-red-700',
          )}
        >
          {message}
        </div>
      )}

      <div className="flex items-center justify-end gap-3 border-t border-slate-200/80 pt-5">
        <Link
          href="/admin/users"
          className="rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 transition-colors hover:bg-slate-50"
        >
          Cancel
        </Link>
        <button
          type="submit"
          disabled={loading}
          className={cn(BRAND_BUTTON_CLASS, 'px-5 py-2.5 text-sm')}
        >
          {loading && <Loader2 className="h-4 w-4 animate-spin" />}
          {loading ? 'Saving…' : 'Save Changes'}
        </button>
      </div>
    </form>
  );
}
