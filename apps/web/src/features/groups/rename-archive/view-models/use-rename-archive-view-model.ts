'use client';

import { useState } from 'react';

import { groupsRepository } from '../../data/groups-repository';
import {
  doneText,
  nameProblem,
  renameArchiveError,
  type RenameArchiveAction,
  type RenameArchiveTarget,
} from '../model/rename-archive-rules';

export type { RenameArchiveTarget } from '../model/rename-archive-rules';

export interface RenameArchiveViewModel {
  open: { action: 'rename' | 'archive'; target: RenameArchiveTarget } | null;
  name: string;
  nameHint: string | null;
  withRepositories: boolean;
  busyId: string | null;
  error: string | null;
  notice: string | null;
  canSubmit: boolean;
  start: (action: 'rename' | 'archive', target: RenameArchiveTarget) => void;
  restore: (target: RenameArchiveTarget) => Promise<void>;
  setName: (value: string) => void;
  setWithRepositories: (value: boolean) => void;
  submit: () => Promise<void>;
  close: () => void;
  dismissNotice: () => void;
}

function send(
  action: RenameArchiveAction,
  { kind, id }: RenameArchiveTarget,
  name: string,
  archiveRepositories: boolean,
): Promise<unknown> {
  if (kind === 'repository') {
    if (action === 'rename') return groupsRepository.renameRepository(id, name);
    return action === 'archive'
      ? groupsRepository.archiveRepository(id)
      : groupsRepository.restoreRepository(id);
  }
  if (action === 'rename')
    return groupsRepository.updateDeliveryProject(id, { name });
  return action === 'archive'
    ? groupsRepository.archiveDeliveryProject(id, { archiveRepositories })
    : groupsRepository.reopenDeliveryProject(id);
}

export function useRenameArchiveViewModel({
  onChanged,
}: {
  onChanged: (action: RenameArchiveAction, target: RenameArchiveTarget) => void;
}): RenameArchiveViewModel {
  const [open, setOpen] = useState<RenameArchiveViewModel['open']>(null);
  const [name, setName] = useState('');
  const [withRepositories, setWithRepositories] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const problem =
    open?.action === 'rename' ? nameProblem(open.target, name) : null;

  async function run(
    action: RenameArchiveAction,
    target: RenameArchiveTarget,
  ): Promise<string | null> {
    if (busyId) return null;
    setBusyId(target.id);
    setError(null);
    try {
      await send(action, target, name.trim(), withRepositories);
      setOpen(null);
      setNotice(doneText(action, target, name.trim()));
      onChanged(action, target);
      return null;
    } catch (cause) {
      return renameArchiveError(cause);
    } finally {
      setBusyId(null);
    }
  }

  return {
    open,
    name,
    nameHint: problem ? problem : null,
    withRepositories,
    busyId,
    error,
    notice,
    canSubmit: problem === null,
    start: (action, target) => {
      setOpen({ action, target });
      setName(target.name);
      setWithRepositories(false);
      setError(null);
    },
    restore: async (target) => {
      const refusal = await run('restore', target);
      if (refusal) setNotice(refusal);
    },
    setName,
    setWithRepositories,
    submit: async () => {
      if (open && problem === null)
        setError(await run(open.action, open.target));
    },
    close: () => {
      if (!busyId) setOpen(null);
    },
    dismissNotice: () => setNotice(null),
  };
}
