'use client';

import Link from 'next/link';
import { useState } from 'react';
import { Loader2, MoreHorizontal, Sparkles } from 'lucide-react';
import { toast } from 'sonner';
import { type Profile } from '@/lib/types';
import {
  SERVICE_AUTO_ROLE_RULES,
  SPECIALIST_DEFAULT_ROLES,
} from '@/lib/project-categories';
import {
  deleteUser,
  setUserActiveStatus,
  updateUserDefaultRole,
  updateUserRole,
} from '../actions';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import ConfirmationModal from '@/components/ConfirmationModal';

export function UserRow({
  profile,
  specialtyCount = 0,
}: {
  profile: Profile;
  specialtyCount?: number;
}) {
  const [loading, setLoading] = useState(false);
  const [specialtySaving, setSpecialtySaving] = useState(false);
  const [confirmMode, setConfirmMode] = useState<'deactivate' | 'delete' | null>(null);

  const handleRoleChange = async (
    newRole: 'Admin' | 'Instructional Designer' | 'Digital Content Specialist',
  ) => {
    setLoading(true);
    await updateUserRole(profile.id, newRole);
    toast.success(`${profile.full_name} updated to ${newRole}`);
    setLoading(false);
  };

  const handleSpecialtyChange = async (value: string) => {
    setSpecialtySaving(true);
    const res = await updateUserDefaultRole(profile.id, value === 'none' ? null : value);
    if (!res.success) {
      toast.error(res.message || 'Could not update default specialty.');
    } else {
      toast.success(
        value === 'none'
          ? `Cleared default specialty for ${profile.full_name}`
          : `${profile.full_name} set as ${value}`,
      );
    }
    setSpecialtySaving(false);
  };

  const handleSetActive = async (nextActive: boolean) => {
    setConfirmMode(null);
    setLoading(true);
    const res = await setUserActiveStatus(profile.id, nextActive);
    if (!res.success) {
      toast.error(res.message || 'Could not update account status.');
    } else {
      toast.success(res.message);
    }
    setLoading(false);
  };

  const handleConfirmDelete = async () => {
    setConfirmMode(null);
    setLoading(true);
    const res = await deleteUser(profile.id);
    if (res && !res.success) {
      toast.error(
        res.message || 'Cannot delete user with existing projects — use Deactivate instead.',
      );
    } else {
      toast.success(`Deleted ${profile.full_name}`);
    }
    setLoading(false);
  };

  const isDeactivated = profile.is_active === false;

  const roleColors: Record<string, string> = {
    Admin: 'border-amber-200 bg-amber-50 text-amber-800',
    'Instructional Designer': 'border-purple-200 bg-purple-50 text-purple-800',
    'Digital Content Specialist': 'border-blue-200 bg-blue-50 text-blue-800',
  };

  const getAvatarColor = (role: string | null | undefined) => {
    switch (role) {
      case 'Admin':
        return 'border-amber-200 bg-amber-100 text-amber-800';
      case 'Instructional Designer':
        return 'border-purple-200 bg-purple-100 text-purple-800';
      case 'Digital Content Specialist':
        return 'border-blue-200 bg-blue-100 text-blue-800';
      default:
        return 'border-slate-200 bg-slate-100 text-slate-600';
    }
  };

  const activeRule = profile.default_project_role
    ? SERVICE_AUTO_ROLE_RULES.find(r => r.role === profile.default_project_role)
    : null;

  return (
    <>
      <tr className="transition-colors hover:bg-slate-50/70">
        <td className="whitespace-nowrap px-5 py-3.5">
          <div className="flex items-center gap-3">
            <div
              className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full border text-xs font-bold ${getAvatarColor(
                profile.role,
              )}`}
            >
              {profile.full_name?.charAt(0)?.toUpperCase() || '?'}
            </div>
            <div className="min-w-0">
              <div className="truncate text-sm font-semibold text-slate-900">
                {profile.full_name}
              </div>
              <div className="truncate text-xs text-slate-500">
                {profile.email || 'No email'}
              </div>
            </div>
          </div>
        </td>

        <td className="whitespace-nowrap px-5 py-3.5">
          <span
            className={`inline-flex rounded-full border px-2.5 py-0.5 text-xs font-semibold ${
              roleColors[profile.role] || 'border-slate-200 bg-slate-100 text-slate-700'
            }`}
          >
            {profile.role}
          </span>
        </td>

        <td className="whitespace-nowrap px-5 py-3.5">
          {isDeactivated ? (
            <span className="inline-flex items-center rounded-full border border-slate-200 bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-600">
              Deactivated
            </span>
          ) : (
            <div className="flex flex-wrap items-center gap-2">
              <Select
                value={profile.default_project_role || 'none'}
                disabled={specialtySaving}
                onValueChange={handleSpecialtyChange}
              >
                <SelectTrigger
                  aria-label={`Default specialty for ${profile.full_name}`}
                  className="h-8 w-[195px] bg-white px-2.5 text-xs font-medium"
                >
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">None (manual)</SelectItem>
                  {SPECIALIST_DEFAULT_ROLES.map(role => (
                    <SelectItem key={role} value={role}>
                      {role}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>

              {specialtySaving ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin text-slate-400" />
              ) : profile.default_project_role ? (
                specialtyCount === 1 ? (
                  <span
                    title={
                      activeRule
                        ? `Auto-suggested when ${activeRule.triggerServices.join(' or ')} is selected`
                        : 'Auto-suggested on new projects'
                    }
                    className="inline-flex items-center gap-1 rounded-full border border-[var(--brand-border)] bg-[var(--brand-soft)] px-2 py-0.5 text-[11px] font-semibold text-[color:var(--brand-ink)]"
                  >
                    <Sparkles className="h-3 w-3 text-[color:var(--brand)]" />
                    Auto-tag
                  </span>
                ) : (
                  <span
                    title="2 or more staff hold this specialty, so projects will not auto-pick one person."
                    className="inline-flex items-center rounded-full border border-slate-200 bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600"
                  >
                    Shared ({specialtyCount}) · manual
                  </span>
                )
              ) : null}
            </div>
          )}
        </td>

        <td className="whitespace-nowrap px-5 py-3.5 text-right text-sm font-medium">
          {loading ? (
            <Loader2 className="ml-auto h-4 w-4 animate-spin text-slate-400" />
          ) : isDeactivated ? (
            <button
              type="button"
              onClick={() => handleSetActive(true)}
              className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition-colors hover:border-[var(--brand-border)] hover:bg-[var(--brand-soft)] hover:text-[color:var(--brand-ink)]"
            >
              Reactivate
            </button>
          ) : (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" className="h-8 w-8 p-0 text-slate-500 hover:text-slate-900">
                  <span className="sr-only">Open menu</span>
                  <MoreHorizontal className="h-4 w-4" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="rounded-xl border-slate-300/90 shadow-lg">
                <DropdownMenuLabel>Actions</DropdownMenuLabel>
                <DropdownMenuItem asChild className="cursor-pointer">
                  <Link href={`/admin/users/${profile.id}`}>Edit Details</Link>
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuLabel>Quick Role Change</DropdownMenuLabel>
                <DropdownMenuItem onClick={() => handleRoleChange('Admin')}>
                  Make Admin
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => handleRoleChange('Instructional Designer')}>
                  Make Instructional Designer
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => handleRoleChange('Digital Content Specialist')}>
                  Make DCS
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  onClick={() => setConfirmMode('deactivate')}
                  className="text-amber-700 focus:text-amber-800"
                >
                  Deactivate User
                </DropdownMenuItem>
                <DropdownMenuItem
                  onClick={() => setConfirmMode('delete')}
                  className="text-red-600 focus:text-red-600"
                >
                  Delete User
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          )}
        </td>
      </tr>

      <ConfirmationModal
        isOpen={confirmMode === 'deactivate'}
        onClose={() => setConfirmMode(null)}
        onConfirm={() => handleSetActive(false)}
        title={`Deactivate ${profile.full_name}?`}
        variant="warning"
        confirmText="Deactivate User"
        description="They will immediately lose access to the app, their default specialty will be cleared, and they will be hidden from future project pickers. All historical projects, videos, and KPI reports stay 100% intact."
      />

      <ConfirmationModal
        isOpen={confirmMode === 'delete'}
        onClose={() => setConfirmMode(null)}
        onConfirm={handleConfirmDelete}
        title={`Permanently delete ${profile.full_name}?`}
        variant="danger"
        confirmText="Delete Permanently"
        description="Users who have past projects or edited videos cannot be deleted — use Deactivate instead so KPI history stays intact."
      />
    </>
  );
}
