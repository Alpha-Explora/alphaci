'use client';

import './rename-archive.css';

import { FormDialog } from '@/features/groups/workspace';

import type { RenameArchiveViewModel } from '../view-models/use-rename-archive-view-model';

type Props = Readonly<{ vm: RenameArchiveViewModel }>;

const DESCRIPTIONS = {
  rename: {
    project: 'Only AlphaCI shows this name. GitHub has no Projects to rename.',
    repository:
      'GitHub is renamed too, and forwards the old address. Check the next Render or Vercel deploy afterwards.',
  },
  archive: {
    project:
      'It leaves the Projects page. Restore it from Archived at any time.',
    repository:
      'GitHub makes it read-only: no pushes, merges or pipeline runs. Restore it at any time.',
  },
} as const;

function NameField({ vm }: Props) {
  return (
    <label className="hier-field rename-archive__name">
      <span className="hier-field-label">Name</span>
      <input
        className="hier-input"
        value={vm.name}
        maxLength={200}
        autoComplete="off"
        aria-invalid={vm.nameHint !== null}
        onChange={(event) => vm.setName(event.target.value)}
      />
      {vm.nameHint ? (
        <span className="hier-field-hint">{vm.nameHint}</span>
      ) : null}
    </label>
  );
}

function AlsoRepositories({ vm }: Props) {
  const count = vm.open?.target.repositories ?? 0;
  if (count === 0) return null;
  return (
    <label className="rename-archive__option">
      <input
        type="checkbox"
        checked={vm.withRepositories}
        onChange={(event) => vm.setWithRepositories(event.target.checked)}
      />
      <span>
        Also archive{' '}
        {count === 1 ? 'its repository' : `its ${count} repositories`} on GitHub
        <span className="hier-field-hint">
          Nobody can push or merge until they are restored.
        </span>
      </span>
    </label>
  );
}

export function RenameArchiveDialogs({ vm }: Props) {
  if (!vm.open) return null;
  const { action, target } = vm.open;
  const verb = action === 'rename' ? 'Rename' : 'Archive';
  return (
    <FormDialog
      open
      onClose={vm.close}
      title={
        action === 'rename'
          ? `Rename ${target.name}`
          : `Archive ${target.name}?`
      }
      description={DESCRIPTIONS[action][target.kind]}
      submitLabel={verb}
      submitting={vm.busyId !== null}
      error={vm.error}
      canSubmit={vm.canSubmit}
      onSubmit={() => void vm.submit()}
    >
      {action === 'rename' ? (
        <NameField vm={vm} />
      ) : (
        <AlsoRepositories vm={vm} />
      )}
    </FormDialog>
  );
}

export function RenameArchiveNotice({ vm }: Props) {
  if (!vm.notice) return null;
  return (
    <div className="rename-archive__notice" role="status">
      <p>{vm.notice}</p>
      <button type="button" className="ghost-button" onClick={vm.dismissNotice}>
        Dismiss
      </button>
    </div>
  );
}
