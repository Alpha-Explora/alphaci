'use client';

import type { AppRole } from '@/shared/api/contracts';

import { useCurrentIterationViewModel } from './use-current-iteration-view-model';
import {
  useStartIterationViewModel,
  type StartIterationViewModel,
} from './use-start-iteration-view-model';

export function useNextIterationViewModel(options: {
  deliveryProjectId: string | null;
  enabled: boolean;
  appRole: AppRole | null | undefined;
}): StartIterationViewModel {
  const { deliveryProjectId, enabled, appRole } = options;
  const iteration = useCurrentIterationViewModel({
    deliveryProjectId,
    enabled,
  });
  return useStartIterationViewModel({
    deliveryProjectId: deliveryProjectId ?? '',
    current: iteration.current,
    appRole,
  });
}
