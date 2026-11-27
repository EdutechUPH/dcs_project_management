'use client';

import { useState } from 'react';
import { Check, Loader2, X } from 'lucide-react';
import { toast } from 'sonner';
import { type Profile } from '@/lib/types';
import { approveUser, rejectUser } from './actions';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import ConfirmationModal from '@/components/ConfirmationModal';

export function PendingUserRow({ profile }: { profile: Profile }) {
  const [loading, setLoading] = useState(false);
  const [showRejectConfirm, setShowRejectConfirm] = useState(false);

  const handleApprove = async (role: string) => {
    setLoading(true);
    const res = await approveUser(profile.id, role);
    if (res?.error) toast.error(res.error);
    else toast.success(`User approved as ${role}`);
    setLoading(false);
  };

  const handleConfirmReject = async () => {
    setShowRejectConfirm(false);
    setLoading(true);
    const res = await rejectUser(profile.id);
    if (res?.error) toast.error(res.error);
    else toast.success('User request rejected.');
    setLoading(false);
  };

  return (
    <>
      <tr className="bg-amber-50/40">
        <td className="whitespace-nowrap px-5 py-3.5">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-amber-200 bg-amber-100 text-xs font-bold text-amber-800">
              {profile.full_name?.charAt(0)?.toUpperCase() || '?'}
            </div>
            <div>
              <div className="text-sm font-semibold text-slate-900">{profile.full_name}</div>
              <div className="text-xs text-slate-500">{profile.email || 'No email'}</div>
            </div>
          </div>
        </td>
        <td className="whitespace-nowrap px-5 py-3.5">
          <span className="inline-flex rounded-full border border-amber-200 bg-amber-100 px-2.5 py-0.5 text-xs font-semibold text-amber-800">
            Pending Approval
          </span>
        </td>
        <td className="whitespace-nowrap px-5 py-3.5 text-right text-sm font-medium">
          {loading ? (
            <Loader2 className="ml-auto h-4 w-4 animate-spin text-slate-400" />
          ) : (
            <div className="flex justify-end gap-2">
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button size="sm" className="gap-1 bg-emerald-600 text-white hover:bg-emerald-700">
                    <Check className="h-4 w-4" /> Approve
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="rounded-xl border-slate-300/90 shadow-lg">
                  <DropdownMenuItem onClick={() => handleApprove('Instructional Designer')}>
                    As Instructional Designer
                  </DropdownMenuItem>
                  <DropdownMenuItem onClick={() => handleApprove('Digital Content Specialist')}>
                    As Digital Content Specialist
                  </DropdownMenuItem>
                  <DropdownMenuItem onClick={() => handleApprove('Admin')}>
                    As Admin
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>

              <Button
                size="sm"
                variant="destructive"
                onClick={() => setShowRejectConfirm(true)}
                className="gap-1"
              >
                <X className="h-4 w-4" /> Reject
              </Button>
            </div>
          )}
        </td>
      </tr>

      <ConfirmationModal
        isOpen={showRejectConfirm}
        onClose={() => setShowRejectConfirm(false)}
        onConfirm={handleConfirmReject}
        title={`Reject ${profile.full_name}'s request?`}
        variant="danger"
        confirmText="Reject & Remove"
        description="This removes their pending profile request. They will not be able to access the workspace."
      />
    </>
  );
}
