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
import {
  useQaRunViewModel,
  type QaRunViewModel,
} from './use-qa-run-view-model';
import {
  useStudioChecklistsViewModel,
  type StudioChecklistsViewModel,
} from './use-studio-checklists-view-model';

export interface StudioRunsViewModel {
  status: ProjectRunViewModel['status'];
  projectMode: boolean;
  projectRun: ProjectRunViewModel;
  checklists: StudioChecklistsViewModel;
  run: QaRunViewModel;
  promotion: QaPromotionViewModel;
  delivery: PoDeliveryViewModel;
}

function repositoryWatch(run: QaRunViewModel): string | null {
  if (run.status !== 'ready' && run.status !== 'starting') return null;
  const current = run.run;
  return [current?.id, current?.status, current?.signoff?.id]
    .map((part) => part ?? '')
    .join('|');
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
  branch: string | null;
}): StudioRunsViewModel {
  const { projectId, appRole, qaScope, branch } = options;
  const enabled = Boolean(projectId);
  const projectRun = useProjectRunViewModel({
    deliveryProjectId:
      qaScope.kind === 'project' ? qaScope.deliveryProjectId : null,
    enabled,
  });
  const projectMode =
    qaScope.kind === 'project' && projectRun.status !== 'unavailable';
  const legacyEnabled = enabled && qaScope.kind !== 'pending' && !projectMode;
  const checklists = useStudioChecklistsViewModel({
    projectId,
    enabled: legacyEnabled,
  });
  const run = useQaRunViewModel({
    projectId,
    enabled: legacyEnabled,
    branch,
    checklistId: checklists.selected?.id ?? null,
  });
  const promotion = useQaPromotionViewModel({
    projectId,
    enabled,
    appRole,
    watch: projectMode ? projectWatch(projectRun) : repositoryWatch(run),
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
    checklists,
    run,
    promotion,
    delivery,
  };
}
