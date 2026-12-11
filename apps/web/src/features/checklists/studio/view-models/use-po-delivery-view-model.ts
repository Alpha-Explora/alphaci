'use client';

import { useState } from 'react';
import { useCapabilities } from '@/features/capabilities/current';

import type { AppRole } from '@/shared/api/contracts';

import { iterationsRepository } from '../../data/iterations-repository';
import {
  useCurrentIterationViewModel,
  useStartIterationViewModel,
  type CurrentIterationViewModel,
  type StartIterationViewModel,
} from '../../iteration';
import {
  canOfferMergeAll,
  mergeAllError,
  mergeAllErrorRefreshes,
  pendingRepositories,
} from '../../model/iteration-rules';
import type {
  CoveredRepository,
  MergeAllError,
  MergeAllResult,
} from '../../model/iteration-types';
import { qaSignInHref } from '../../model/qa-automation-rules';
import type { QaPromotionStatus } from '../../model/qa-promotion-types';
import type { QaPromotionViewModel } from './use-qa-promotion-view-model';

export type MergeAllState = 'idle' | 'confirming' | 'merging';

export type MergeAllOutcome =
  | { kind: 'result'; result: MergeAllResult }
  | { kind: 'error'; error: MergeAllError };

export interface PoDeliveryViewModel {
  iteration: CurrentIterationViewModel;
  start: StartIterationViewModel;
  canMergeAll: boolean;
  pending: CoveredRepository[];
  mergeState: MergeAllState;
  dialogOpen: boolean;
  dialogError: string | null;
  outcome: MergeAllOutcome | null;
  signInHref: string;
  openConfirm: () => void;
  cancelConfirm: () => void;
  confirmMergeAll: () => Promise<void>;
  retry: () => Promise<void>;
  dismissOutcome: () => void;
}

function promotionWatch(data: QaPromotionStatus | null): string | null {
  if (!data) return null;
  return [
    data.iterationDelivered,
    data.repositoryDelivered,
    data.eligible,
    data.headSha,
  ]
    .map(String)
    .join('|');
}

export function usePoDeliveryViewModel(options: {
  deliveryProjectId: string | null;
  enabled: boolean;
  projectId: string;
  appRole: AppRole | null | undefined;
  promotion: QaPromotionViewModel;
}): PoDeliveryViewModel {
  const { deliveryProjectId, enabled, projectId, appRole, promotion } = options;
  const iteration = useCurrentIterationViewModel({
    deliveryProjectId,
    enabled,
    watch: promotionWatch(promotion.data),
  });
  const [mergeState, setMergeState] = useState<MergeAllState>('idle');
  const [viaDialog, setViaDialog] = useState(false);
  const [dialogError, setDialogError] = useState<string | null>(null);
  const [outcome, setOutcome] = useState<MergeAllOutcome | null>(null);
  const current = iteration.current;
  const pending = current ? pendingRepositories(current) : [];
  const { releaseGovernanceEnabled } = useCapabilities();
  const offer =
    releaseGovernanceEnabled &&
    canOfferMergeAll(current, appRole) &&
    pending.length > 0;
  const start = useStartIterationViewModel({
    deliveryProjectId: deliveryProjectId ?? '',
    current,
    appRole,
    onStarted: promotion.reload,
  });

  function refresh() {
    iteration.reload();
    promotion.reload();
  }

  async function run(fromDialog: boolean) {
    if (!deliveryProjectId) return;
    setViaDialog(fromDialog);
    setMergeState('merging');
    setDialogError(null);
    try {
      const result = await iterationsRepository.mergeAll(deliveryProjectId);
      setOutcome({ kind: 'result', result });
      setMergeState('idle');
      setViaDialog(false);
      refresh();
    } catch (cause) {
      const error = mergeAllError(cause);
      if (fromDialog && error.kind === 'failed') {
        setDialogError(error.message);
        setMergeState('confirming');
        return;
      }
      setOutcome({ kind: 'error', error });
      setMergeState('idle');
      setViaDialog(false);
      if (mergeAllErrorRefreshes(error)) refresh();
    }
  }

  return {
    iteration,
    start,
    canMergeAll: offer,
    pending,
    mergeState,
    dialogOpen:
      mergeState === 'confirming' || (mergeState === 'merging' && viaDialog),
    dialogError,
    outcome,
    signInHref: qaSignInHref(projectId),
    openConfirm: () => {
      if (!offer || mergeState !== 'idle') return;
      setDialogError(null);
      setOutcome(null);
      setMergeState('confirming');
    },
    cancelConfirm: () => {
      if (mergeState === 'merging') return;
      setMergeState('idle');
      setDialogError(null);
    },
    confirmMergeAll: async () => {
      if (!offer || mergeState !== 'confirming') return;
      await run(true);
    },
    retry: async () => {
      if (mergeState !== 'idle') return;
      await run(false);
    },
    dismissOutcome: () => setOutcome(null),
  };
}
