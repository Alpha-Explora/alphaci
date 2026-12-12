'use client';

import type { AppRole } from '@/shared/api/contracts';

import type { QaScope } from '../../model/qa-scope';
import {
  usePoDeliveryViewModel,
  type PoDeliveryViewModel,
} from './use-po-delivery-view-model';
import {
  useProjectRunViewModel,
  type ProjectRunViewModel,
} from './use-project-run-view-model';
import {
  useQaPromotionViewModel,
  type QaPromotionViewModel,
} from './use-qa-promotion-view-model';

export interface StudioRunsViewModel {
  status: ProjectRunViewModel['status'];
  projectMode: boolean;
  projectRun: ProjectRunViewModel;
  promotion: QaPromotionViewModel;
  delivery: PoDeliveryViewModel;
}

function projectWatch(run: ProjectRunViewModel): string | null {
  if (run.status !== 'ready' && run.status !== 'starting') return null;
  const current = run.run;
  return ['project', current?.id, current?.status, current?.signoff?.id]
    .map((part) => part ?? '')
    .join('|');
}

export function useStudioRunsViewModel(options: {
  projectId: string;
  appRole: AppRole | null | undefined;
  qaScope: QaScope;
}): StudioRunsViewModel {
  const { projectId, appRole, qaScope } = options;
  const enabled = Boolean(projectId);
  const projectRun = useProjectRunViewModel({
    deliveryProjectId:
      qaScope.kind === 'project' ? qaScope.deliveryProjectId : null,
    enabled,
  });
  const projectMode =
    qaScope.kind === 'project' && projectRun.status !== 'unavailable';
  const promotion = useQaPromotionViewModel({
    projectId,
    enabled,
    appRole,
    watch: projectMode ? projectWatch(projectRun) : null,
  });
  const delivery = usePoDeliveryViewModel({
    deliveryProjectId:
      qaScope.kind === 'project' ? qaScope.deliveryProjectId : null,
    enabled: enabled && projectMode,
    projectId,
    appRole,
    promotion,
  });
  return {
    status: projectRun.status,
    projectMode,
    projectRun,
    promotion,
    delivery,
  };
}
