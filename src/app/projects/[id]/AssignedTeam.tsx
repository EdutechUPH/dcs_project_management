// src/app/projects/[id]/AssignedTeam.tsx
'use client';

import { useActionState, useMemo, useRef, useState } from 'react';
import { Trash2, UserPlus, Users } from 'lucide-react';
import { assignTeamMember, removeTeamMemberAssignment } from './actions';
import SubmitButton from '@/components/SubmitButton';
import { type Assignment, type Profile, type Video } from '@/lib/types';
import { MAIN_EDITOR_ROLE, PROJECT_ROLES } from '@/lib/constants';
import { getCategoryConfig, roleGroupsForCategory } from '@/lib/project-categories';
import { roleTheme } from '@/lib/roles';
import { cn } from '@/lib/utils';
import ConfirmationModal from '@/components/ConfirmationModal';
import {
  BRAND_BUTTON_CLASS,
  FieldLabel,
  FormSectionCard,
} from '@/components/projects/FormPrimitives';
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';

type Workload = {
  member_name: string;
  active_videos: number;
  load_label?: string;
};

type AssignedTeamProps = {
  projectId: number;
  projectCategory?: string | null;
  workScope?: string[];
  assignments: Assignment[];
  profiles: Profile[];
  workloadData: Workload[];
  /** Needed to tell the user exactly which videos an assignment will and will not touch. */
  videos: Video[];
};

const initialState = { message: '' };

function getInitials(name: string) {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map(w => w[0])
    .join('')
    .toUpperCase();
}

export default function AssignedTeam({
  projectId,
  projectCategory,
  workScope,
  assignments,
  profiles,
  workloadData,
  videos,
}: AssignedTeamProps) {
  const categoryCfg = getCategoryConfig(projectCategory);
  const roleGroups = useMemo(
    () => roleGroupsForCategory(projectCategory, PROJECT_ROLES, workScope),
    [projectCategory, workScope],
  );
  const assignMemberWithId = assignTeamMember.bind(null, projectId);
  const [state, formAction] = useActionState(assignMemberWithId, initialState);

  const [removeState, removeFormAction] = useActionState(removeTeamMemberAssignment, initialState);

  // ---------------------------------------------------------------------
  // Assigning a main editor rewrites who gets credited for finished work, so it is never
  // submitted straight from the form — the dialog states the exact counts first.
  // ---------------------------------------------------------------------
  const assignFormRef = useRef<HTMLFormElement>(null);
  const [pendingAssign, setPendingAssign] = useState<{ profileId: string; role: string } | null>(
    null,
  );
  const [reassignAll, setReassignAll] = useState(false);
  const [removeTarget, setRemoveTarget] = useState<Assignment | null>(null);

  const nameOf = (profileId: string | null | undefined) =>
    profiles.find(p => p.id === profileId)?.full_name ?? 'Unassigned';

  /** How the project's videos are credited right now. */
  const creditBreakdown = useMemo(() => {
    const noEditor = videos.filter(v => !v.main_editor_id);
    const byEditor = new Map<string, number>();
    videos.forEach(v => {
      if (!v.main_editor_id) return;
      byEditor.set(v.main_editor_id, (byEditor.get(v.main_editor_id) ?? 0) + 1);
    });
    return { noEditor: noEditor.length, byEditor, total: videos.length };
  }, [videos]);

  const handleAssignSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    // Already confirmed: confirmAssign re-submits this same form, and without this the guard
    // below would cancel it and reopen the dialog forever.
    if (pendingAssign) return;

    const data = new FormData(event.currentTarget);
    const role = data.get('role') as string;
    const profileId = data.get('profile_id') as string;

    // Only the main-editor role touches video credit; every other role is a plain insert.
    if (role !== MAIN_EDITOR_ROLE || !profileId) return;

    event.preventDefault();
    setReassignAll(false);
    setPendingAssign({ profileId, role });
  };

  const confirmAssign = () => {
    // requestSubmit rather than submit(): it runs the React action, and by now the hidden
    // reassign_all input reflects the choice made in the dialog.
    assignFormRef.current?.requestSubmit();
    setPendingAssign(null);
  };

  const removeFormRef = useRef<HTMLFormElement>(null);
  const confirmRemove = () => {
    removeFormRef.current?.requestSubmit();
    setRemoveTarget(null);
  };

  const pendingName = pendingAssign ? nameOf(pendingAssign.profileId) : '';
  const othersCredited = pendingAssign
    ? Array.from(creditBreakdown.byEditor.entries()).filter(([id]) => id !== pendingAssign.profileId)
    : [];
  const alreadyTheirs = pendingAssign ? creditBreakdown.byEditor.get(pendingAssign.profileId) ?? 0 : 0;
  const othersTotal = othersCredited.reduce((sum, [, count]) => sum + count, 0);

  const removeVideoCount = removeTarget
    ? creditBreakdown.byEditor.get(removeTarget.profiles?.id ?? '') ?? 0
    : 0;

  const profilesByRole = useMemo(() => {
    const workloadMap = new Map(
      (workloadData || []).map(item => [item.member_name, item]),
    );
    const enriched = profiles
      .filter(profile => profile.is_active !== false)
      .map(profile => {
        const wl = workloadMap.get(profile.full_name);
        const activeVideos = wl?.active_videos || 0;
        return {
          ...profile,
          workload: activeVideos,
          workloadLabel: wl?.load_label ?? `${activeVideos} active videos`,
        };
      });

    enriched.sort((a, b) => a.full_name.localeCompare(b.full_name));

    return {
      dcs: enriched.filter(p => p.role === 'Digital Content Specialist'),
      id: enriched.filter(p => p.role === 'Instructional Designer'),
      admin: enriched.filter(p => p.role === 'Admin'),
      others: enriched.filter(
        p => !['Digital Content Specialist', 'Instructional Designer', 'Admin'].includes(p.role),
      ),
    };
  }, [profiles, workloadData]);

  const validAssignments = assignments.filter(a => a.profiles);

  return (
    <>
      <FormSectionCard
        icon={<Users className="h-4.5 w-4.5" />}
        title="Team Members"
        accent="violet"
        compact
        badge={`${validAssignments.length} assigned`}
      >
        {/* Current Roster */}
        <div className="space-y-2.5">
          {validAssignments.length > 0 ? (
            validAssignments.map(assignment => {
              const theme = roleTheme(assignment.profiles.role);
              return (
                <div
                  key={assignment.id}
                  className="flex items-center justify-between gap-3 rounded-xl border border-slate-200/80 bg-slate-50/70 px-3.5 py-2.5"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <span
                      className={cn(
                        'flex h-8 w-8 shrink-0 items-center justify-center rounded-full border text-xs font-semibold',
                        theme.headingClass,
                      )}
                    >
                      {getInitials(assignment.profiles.full_name)}
                    </span>
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <p className="truncate text-sm font-semibold text-slate-900">
                          {assignment.profiles.full_name}
                        </p>
                        {assignment.profiles.is_active === false && (
                          <span className="shrink-0 rounded-full border border-slate-200 bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-500">
                            Former
                          </span>
                        )}
                      </div>
                      <p className="truncate text-xs text-slate-500">{assignment.role}</p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setRemoveTarget(assignment)}
                    aria-label={`Remove ${assignment.profiles.full_name}`}
                    className="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-red-50 hover:text-red-600"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              );
            })
          ) : (
            <p className="rounded-xl border border-dashed border-slate-200 bg-slate-50/60 px-4 py-4 text-center text-sm text-slate-500">
              No team members assigned yet.
            </p>
          )}
          {removeState?.message && (
            <p className="text-xs font-medium text-red-600">{removeState.message}</p>
          )}
        </div>

        {/* Assign Member Form */}
        <form
          ref={assignFormRef}
          action={formAction}
          onSubmit={handleAssignSubmit}
          className="mt-5 space-y-3.5 border-t border-slate-200/80 pt-5"
        >
          {/* Read by assignTeamMember; only ever 'on' when ticked in the dialog. */}
          <input type="hidden" name="reassign_all" value={reassignAll ? 'on' : 'off'} />

          <div>
            <FieldLabel>Team Member</FieldLabel>
            <div className="mt-1.5">
              <Select name="profile_id" required>
                <SelectTrigger className="h-10 w-full rounded-lg border-slate-300 bg-slate-50/60 text-sm shadow-2xs hover:bg-white">
                  <SelectValue placeholder="Select a member…" />
                </SelectTrigger>
                <SelectContent>
                  {profilesByRole.dcs.length > 0 && (
                    <SelectGroup>
                      <SelectLabel className="border-b border-blue-100 bg-blue-50/50 font-bold text-blue-800">
                        Digital Content Specialists
                      </SelectLabel>
                      {profilesByRole.dcs.map(p => (
                        <SelectItem
                          key={p.id}
                          value={p.id}
                          className="cursor-pointer py-2 pl-6 transition-colors focus:bg-blue-50 focus:text-blue-900 data-[highlighted]:bg-blue-50"
                        >
                          {p.full_name}{' '}
                          <span className="ml-1 text-muted-foreground">
                            ({p.workloadLabel})
                          </span>
                        </SelectItem>
                      ))}
                    </SelectGroup>
                  )}
                  {profilesByRole.id.length > 0 && (
                    <SelectGroup>
                      <SelectLabel className="mt-2 border-b border-purple-100 bg-purple-50/50 font-bold text-purple-800">
                        Instructional Designers
                      </SelectLabel>
                      {profilesByRole.id.map(p => (
                        <SelectItem
                          key={p.id}
                          value={p.id}
                          className="cursor-pointer py-2 pl-6 transition-colors focus:bg-purple-50 focus:text-purple-900 data-[highlighted]:bg-purple-50"
                        >
                          {p.full_name}{' '}
                          <span className="ml-1 text-muted-foreground">
                            ({p.workloadLabel})
                          </span>
                        </SelectItem>
                      ))}
                    </SelectGroup>
                  )}
                  {profilesByRole.admin.length > 0 && (
                    <SelectGroup>
                      <SelectLabel className="mt-2 border-b border-yellow-100 bg-yellow-50/50 font-bold text-yellow-800">
                        Admins
                      </SelectLabel>
                      {profilesByRole.admin.map(p => (
                        <SelectItem
                          key={p.id}
                          value={p.id}
                          className="cursor-pointer py-2 pl-6 transition-colors focus:bg-yellow-50 focus:text-yellow-900 data-[highlighted]:bg-yellow-50"
                        >
                          {p.full_name}{' '}
                          <span className="ml-1 text-muted-foreground">
                            ({p.workloadLabel})
                          </span>
                        </SelectItem>
                      ))}
                    </SelectGroup>
                  )}
                </SelectContent>
              </Select>
            </div>
          </div>

          <div>
            <FieldLabel>Project Role</FieldLabel>
            <div className="mt-1.5">
              <Select name="role" required>
                <SelectTrigger className="h-10 w-full rounded-lg border-slate-300 bg-slate-50/60 text-sm shadow-2xs hover:bg-white">
                  <SelectValue placeholder="Select a role…" />
                </SelectTrigger>
                <SelectContent>
                  <SelectGroup>
                    <SelectLabel className="border-b border-blue-100 bg-blue-50/60 py-1 font-bold text-blue-800">
                      {workScope && workScope.length > 0
                        ? 'Recommended for selected services'
                        : `Recommended for ${categoryCfg.shortLabel}`}
                    </SelectLabel>
                    {roleGroups.recommended.map(role => (
                      <SelectItem
                        key={role}
                        value={role}
                        className="cursor-pointer py-1.5 pl-8 transition-colors focus:bg-blue-50 focus:text-blue-900 data-[highlighted]:bg-blue-50"
                      >
                        {role}
                      </SelectItem>
                    ))}
                  </SelectGroup>
                  {roleGroups.other.length > 0 && (
                    <SelectGroup>
                      <SelectLabel className="mt-1 border-b border-slate-200 bg-slate-50 py-1 font-bold text-slate-600">
                        Other Roles
                      </SelectLabel>
                      {roleGroups.other.map(role => (
                        <SelectItem
                          key={role}
                          value={role}
                          className="cursor-pointer py-1.5 pl-8 transition-colors focus:bg-slate-100 data-[highlighted]:bg-slate-100"
                        >
                          {role}
                        </SelectItem>
                      ))}
                    </SelectGroup>
                  )}
                </SelectContent>
              </Select>
            </div>
          </div>

          <SubmitButton
            className={cn(BRAND_BUTTON_CLASS, 'w-full py-2.5 text-sm')}
            pendingText="Assigning…"
          >
            <UserPlus className="h-4 w-4" />
            Assign Member
          </SubmitButton>
          {state?.message && <p className="text-xs font-medium text-red-600">{state.message}</p>}
        </form>
      </FormSectionCard>

      {/* One hidden form drives whichever removal was confirmed, so the dialog owns the decision. */}
      <form ref={removeFormRef} action={removeFormAction} className="hidden">
        <input type="hidden" name="assignmentId" value={removeTarget?.id ?? ''} />
        <input type="hidden" name="projectId" value={projectId} />
      </form>

      <ConfirmationModal
        isOpen={pendingAssign !== null}
        onClose={() => setPendingAssign(null)}
        onConfirm={confirmAssign}
        title={`Make ${pendingName} the main editor?`}
        variant={reassignAll ? 'danger' : 'warning'}
        confirmText={reassignAll ? `Reassign all ${creditBreakdown.total} videos` : 'Assign'}
        wide
        description={
          <>
            <p>
              Editing credit in analytics comes from each video individually, so this decides who
              gets credited for the work on this project.
            </p>
            <ul className="space-y-1.5 rounded-lg bg-gray-50 p-3 text-gray-700">
              <li>
                <span className="font-semibold text-gray-900">{creditBreakdown.noEditor}</span> of{' '}
                {creditBreakdown.total} videos have no editor yet — these will be credited to{' '}
                <span className="font-medium text-gray-900">{pendingName}</span>.
              </li>
              {alreadyTheirs > 0 && (
                <li>
                  <span className="font-semibold text-gray-900">{alreadyTheirs}</span>{' '}
                  {alreadyTheirs === 1 ? 'video is' : 'videos are'} already credited to them.
                </li>
              )}
              {othersCredited.length > 0 && (
                <li>
                  <span className="font-semibold text-gray-900">{othersTotal}</span>{' '}
                  {othersTotal === 1 ? 'video is' : 'videos are'} credited to someone else (
                  {othersCredited.map(([id, count]) => `${nameOf(id)} — ${count}`).join(', ')}) and
                  will be <span className="font-medium">left unchanged</span>.
                </li>
              )}
              {creditBreakdown.noEditor === 0 &&
                othersCredited.length === 0 &&
                alreadyTheirs === 0 && (
                  <li>This project has no videos yet, so nothing changes until videos are added.</li>
                )}
            </ul>
            {creditBreakdown.noEditor === 0 && othersTotal > 0 && !reassignAll && (
              <p className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-amber-900">
                Every video already has an editor, so <strong>{pendingName}</strong> would be
                credited with nothing. Tick the box below if this is a hand-over.
              </p>
            )}
          </>
        }
      >
        {othersTotal > 0 && (
          <label className="flex cursor-pointer items-start gap-2.5 rounded-lg border border-gray-200 p-3 text-sm hover:bg-gray-50">
            <input
              type="checkbox"
              checked={reassignAll}
              onChange={e => setReassignAll(e.target.checked)}
              className="mt-0.5 h-4 w-4 rounded border-gray-300"
            />
            <span className="text-gray-700">
              <span className="font-medium text-gray-900">
                Also reassign the {othersTotal} {othersTotal === 1 ? 'video' : 'videos'} credited
                to someone else
              </span>
              <span className="mt-0.5 block text-xs text-gray-500">
                Use this for a hand-over. It moves credit for work{' '}
                {othersCredited.map(([id]) => nameOf(id)).join(', ')} may have already done, and
                cannot be undone from here — each video would have to be set back by hand.
              </span>
            </span>
          </label>
        )}
      </ConfirmationModal>

      <ConfirmationModal
        isOpen={removeTarget !== null}
        onClose={() => setRemoveTarget(null)}
        onConfirm={confirmRemove}
        title={`Remove ${removeTarget?.profiles?.full_name ?? 'this member'}?`}
        variant="danger"
        confirmText="Remove"
        description={
          <>
            <p>
              This removes their{' '}
              <span className="font-medium text-gray-900">{removeTarget?.role}</span> assignment on
              this project.
            </p>
            {removeTarget?.role === MAIN_EDITOR_ROLE &&
              (removeVideoCount > 0 ? (
                <p className="rounded-lg bg-gray-50 p-3 text-gray-700">
                  {removeVideoCount} {removeVideoCount === 1 ? 'video stays' : 'videos stay'}{' '}
                  credited to them, which is deliberate — they may have done that work. To move the
                  credit, assign a new main editor and tick the reassign option, or change the
                  editor on each video.
                </p>
              ) : (
                <p className="rounded-lg bg-gray-50 p-3 text-gray-700">
                  No video is credited to them, so no editing credit changes.
                </p>
              ))}
          </>
        }
      />
    </>
  );
}
