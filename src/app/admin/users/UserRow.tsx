"use client"

import Link from 'next/link';
import { useState } from 'react';
import { toast } from 'sonner';
import { Profile } from '@/lib/types';
import { SPECIALIST_DEFAULT_ROLES } from '@/lib/project-categories';
import { updateUserRole, updateUserDefaultRole, deleteUser } from '../actions';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  DropdownMenuLabel,
  DropdownMenuSeparator
} from "@/components/ui/dropdown-menu";
import { MoreHorizontal, Loader2 } from 'lucide-react';

export function UserRow({
  profile,
  specialtyCount = 0,
}: {
  profile: Profile;
  specialtyCount?: number;
}) {
  const [loading, setLoading] = useState(false);
  const [specialtySaving, setSpecialtySaving] = useState(false);

  const handleRoleChange = async (newRole: "Admin" | "Instructional Designer" | "Digital Content Specialist") => {
    setLoading(true);
    await updateUserRole(profile.id, newRole);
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

  const handleDelete = async () => {
    if (confirm("Are you sure you want to remove this user? This cannot be undone.")) {
      setLoading(true);
      await deleteUser(profile.id);
      setLoading(false);
    }
  };

  const roleColors: Record<string, string> = {
    'Admin': 'bg-yellow-100 text-yellow-800',
    'Instructional Designer': 'bg-purple-100 text-purple-800',
    'Digital Content Specialist': 'bg-blue-100 text-blue-800',
  };

  const getAvatarColor = (role: string | null | undefined) => {
    switch(role) {
      case 'Admin': return 'bg-yellow-200 text-yellow-700';
      case 'Instructional Designer': return 'bg-purple-200 text-purple-700';
      case 'Digital Content Specialist': return 'bg-blue-200 text-blue-700';
      default: return 'bg-gray-200 text-gray-500';
    }
  };

  return (
    <tr>
      <td className="px-6 py-4 whitespace-nowrap">
        <div className="flex items-center">
          <div className="h-10 w-10 flex-shrink-0">
            <div className={`h-10 w-10 rounded-full flex items-center justify-center font-bold ${getAvatarColor(profile.role)}`}>
              {profile.full_name?.charAt(0) || '?'}
            </div>
          </div>
          <div className="ml-4">
            <div className="text-sm font-medium text-gray-900">{profile.full_name}</div>
            <div className="text-sm text-gray-500">{profile.email || "No email"}</div>
          </div>
        </div>
      </td>
      <td className="px-6 py-4 whitespace-nowrap">
        <span className={`px-2 inline-flex text-xs leading-5 font-semibold rounded-full ${roleColors[profile.role] || 'bg-gray-100 text-gray-800'}`}>
          {profile.role}
        </span>
      </td>
      <td className="px-6 py-4 whitespace-nowrap">
        <div className="flex items-center gap-2">
          <select
            aria-label={`Default specialty for ${profile.full_name}`}
            value={profile.default_project_role || 'none'}
            disabled={specialtySaving}
            onChange={e => handleSpecialtyChange(e.target.value)}
            className="h-8 rounded-md border border-gray-300 bg-white px-2.5 text-xs font-medium text-gray-800 shadow-2xs transition-colors hover:border-gray-400 focus:border-blue-500 focus:outline-none disabled:opacity-50"
          >
            <option value="none">None (manual)</option>
            {SPECIALIST_DEFAULT_ROLES.map(role => (
              <option key={role} value={role}>
                {role}
              </option>
            ))}
          </select>
          {specialtySaving ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin text-gray-400" />
          ) : profile.default_project_role ? (
            specialtyCount === 1 ? (
              <span className="inline-flex items-center rounded-full bg-blue-50 px-2 py-0.5 text-[11px] font-medium text-blue-700 ring-1 ring-blue-200">
                Auto-tag active
              </span>
            ) : (
              <span
                title="2 or more staff hold this specialty, so projects will not auto-pick one person."
                className="inline-flex items-center rounded-full bg-gray-100 px-2 py-0.5 text-[11px] font-medium text-gray-600 ring-1 ring-gray-200"
              >
                Shared ({specialtyCount}) · manual
              </span>
            )
          ) : null}
        </div>
      </td>
      <td className="px-6 py-4 whitespace-nowrap text-right text-sm font-medium">
        {loading ? <Loader2 className="w-4 h-4 animate-spin ml-auto" /> : (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" className="h-8 w-8 p-0">
                <span className="sr-only">Open menu</span>
                <MoreHorizontal className="h-4 w-4" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuLabel>Actions</DropdownMenuLabel>
              <DropdownMenuItem asChild className="cursor-pointer">
                <Link href={`/admin/users/${profile.id}`}>
                  Edit Details
                </Link>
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
              <DropdownMenuItem onClick={handleDelete} className="text-red-600 focus:text-red-600">
                Delete User
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        )}
      </td>
    </tr>
  );
}