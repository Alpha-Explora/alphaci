'use client';

import type { GroupSummary } from '@/features/groups';
import { useCreateGroupViewModel } from '../view-models/use-create-named-view-model';
import { FormDialog } from './primitives';

export function CreateGroupDialog({
  open,
  onClose,
  onCreated,
}: {
  open: boolean;
  onClose: () => void;
  onCreated: (group: GroupSummary) => void;
}) {
  const vm = useCreateGroupViewModel({ onCreated, onClose });

  return (
    <FormDialog
      open={open}
      portal
      onClose={vm.close}
      title="Create workspace"
      description="A workspace holds your team's Projects, repositories, and members."
      submitLabel="Create workspace"
      submitting={vm.submitting}
      error={vm.error}
      canSubmit={vm.canSubmit}
      onSubmit={vm.submit}
    >
      <div className="hier-field">
        <label className="hier-field-label" htmlFor="group-name">
          Workspace name
        </label>
        <input
          id="group-name"
          className="hier-input"
          value={vm.name}
          onChange={(event) => vm.setName(event.target.value)}
          placeholder="e.g. Payments Platform"
          maxLength={120}
          autoComplete="off"
        />
      </div>
      <div className="hier-field">
        <label className="hier-field-label" htmlFor="group-desc">
          Description <span className="hier-field-hint">(optional)</span>
        </label>
        <textarea
          id="group-desc"
          className="hier-textarea"
          value={vm.description}
          onChange={(event) => vm.setDescription(event.target.value)}
          placeholder="What this workspace is responsible for"
          maxLength={500}
        />
      </div>
    </FormDialog>
  );
}
