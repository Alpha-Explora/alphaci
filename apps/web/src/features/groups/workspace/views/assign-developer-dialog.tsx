'use client';

import type { RepositoryAssignment } from '@/features/groups';
import { useAssignDeveloperViewModel } from '../view-models/use-assign-developer-view-model';
import { FormDialog } from './primitives';

export function AssignDeveloperDialog({
  open,
  groupId,
  repositoryId,
  onClose,
  onAssigned,
}: {
  open: boolean;
  groupId: string;
  repositoryId: string;
  onClose: () => void;
  onAssigned: (assignment: RepositoryAssignment) => void;
}) {
  const vm = useAssignDeveloperViewModel({
    open,
    groupId,
    repositoryId,
    onClose,
    onAssigned,
  });

  return (
    <FormDialog
      open={open}
      onClose={vm.close}
      title="Assign member"
      description="Grant a group member write access to this repository. Access is verified against GitHub before it becomes active."
      submitLabel="Assign access"
      submitting={vm.submitting}
      error={vm.error}
      canSubmit={vm.canSubmit}
      onSubmit={vm.submit}
    >
      <div className="hier-field">
        <label className="hier-field-label" htmlFor="assign-user">
          Group member
        </label>
        <select
          id="assign-user"
          className="hier-select"
          value={vm.userId}
          onChange={(event) => vm.setUserId(event.target.value)}
          disabled={vm.loadingMembers}
        >
          <option value="">
            {vm.loadingMembers ? 'Loading members…' : 'Select a member'}
          </option>
          {vm.members.map((member) => (
            <option key={member.userId} value={member.userId}>
              {member.name ?? member.login} (@{member.login})
            </option>
          ))}
        </select>
        <span className="hier-field-hint">
          Only active Members can be assigned. GitHub access level: write.
        </span>
      </div>
    </FormDialog>
  );
}
