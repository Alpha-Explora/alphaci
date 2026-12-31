'use client';

import { projectQaRunsRepository } from '../../data/project-qa-runs-repository';
import type {
  ProjectQaRun,
  ProjectQaRunPermissions,
} from '../../model/project-run-types';
import type { QaReopenViewModel } from './use-qa-reopen-view-model';
import { useReopenRunViewModel } from './use-qa-reopen-view-model';
import type { QaSignoffViewModel } from './use-qa-signoff-view-model';
import { useSignoffViewModel } from './use-qa-signoff-view-model';

export function useProjectSignoffViewModel(options: {
  deliveryProjectId: string;
  run: ProjectQaRun;
  permissions: Pick<ProjectQaRunPermissions, 'canSignOff'>;
  approvalHold?: string | null;
  onRun: (run: ProjectQaRun) => void;
}): QaSignoffViewModel {
  const { deliveryProjectId, run, permissions, approvalHold, onRun } = options;
  return useSignoffViewModel({
    canSignOff: permissions.canSignOff && run.status === 'open',
    run,
    approvalHold,
    send: async (input) =>
      onRun(
        await projectQaRunsRepository.signoff(deliveryProjectId, run.id, input),
      ),
  });
}

export function useProjectReopenViewModel(options: {
  deliveryProjectId: string;
  run: ProjectQaRun;
  permissions: Pick<ProjectQaRunPermissions, 'canReopen'>;
  onRun: (run: ProjectQaRun) => void;
}): QaReopenViewModel {
  const { deliveryProjectId, run, permissions, onRun } = options;
  return useReopenRunViewModel({
    canReopen: permissions.canReopen && run.status === 'signed_off',
    send: async () =>
      onRun(await projectQaRunsRepository.reopen(deliveryProjectId, run.id)),
  });
}
