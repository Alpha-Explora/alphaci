'use client';

import { type DeliveryProject } from '@/features/groups';
import { useCreateDeliveryProjectViewModel } from '../view-models/use-create-named-view-model';
import { FormDialog } from './primitives';

export function CreateDeliveryProjectDialog({
  open,
  systemId,
  onClose,
  onCreated,
}: {
  open: boolean;
  systemId: string;
  onClose: () => void;
  onCreated: (deliveryProject: DeliveryProject) => void;
}) {
  const vm = useCreateDeliveryProjectViewModel({
    systemId,
    onCreated,
    onClose,
  });

  return (
    <FormDialog
      open={open}
      onClose={vm.close}
      title="Create delivery project"
      description="A delivery project is a delivery initiative under this system. Repositories live under it."
      submitLabel="Create delivery project"
      submitting={vm.submitting}
      error={vm.error}
      canSubmit={vm.canSubmit}
      onSubmit={vm.submit}
    >
      <div className="hier-field">
        <label className="hier-field-label" htmlFor="dp-name">
          Delivery project name
        </label>
        <input
          id="dp-name"
          className="hier-input"
          value={vm.name}
          onChange={(event) => vm.setName(event.target.value)}
          placeholder="e.g. Mobile checkout redesign"
          maxLength={120}
          autoComplete="off"
        />
      </div>
      <div className="hier-field">
        <label className="hier-field-label" htmlFor="dp-desc">
          Description <span className="hier-field-hint">(optional)</span>
        </label>
        <textarea
          id="dp-desc"
          className="hier-textarea"
          value={vm.description}
          onChange={(event) => vm.setDescription(event.target.value)}
          maxLength={500}
        />
      </div>
    </FormDialog>
  );
}
