'use client';

import { useCurrentIterationViewModel } from '../../iteration';
import { iterationNextStep } from '../../model/iteration-start-rules';
import type { CurrentIteration } from '../../model/iteration-types';
import {
  EMPTY_MY_QA_ITEMS_SUMMARY,
  myQaItemsDestination,
  myQaItemsSummaryTotal,
  projectMyItemsSummary,
  repositoryMyItemsSummary,
  type MyQaItemsDestination,
  type MyQaItemsSummaryCounts,
} from '../../model/my-qa-items-summary-rules';
import type { ProjectMyItems } from '../../model/project-run-types';
import type { QaMyItemsResponse } from '../../model/qa-run-types';
import type { QaScope } from '../../model/qa-scope';
import { useMyQaItemsViewModel } from './use-my-qa-items-view-model';
import { useProjectMyItemsViewModel } from './use-project-my-items-view-model';

export type MyQaItemsSummaryStatus = 'hidden' | 'error' | 'ready';

export interface MyQaItemsSummaryViewModel {
  status: MyQaItemsSummaryStatus;
  error: string | null;
  counts: MyQaItemsSummaryCounts;
  total: number;
  destination: MyQaItemsDestination;
  waiting: string | null;
  reload: () => void;
}

function summaryStatus(
  enabled: boolean,
  listStatus: string,
  total: number,
  waiting: string | null,
): MyQaItemsSummaryStatus {
  if (!enabled) return 'hidden';
  if (listStatus === 'error') return 'error';
  if (waiting) return 'ready';
  return listStatus === 'ready' && total > 0 ? 'ready' : 'hidden';
}

function waitingFrom(current: CurrentIteration | null): string | null {
  const step = iterationNextStep(current, null);
  return step.kind === 'waiting' ? step.text : null;
}

function useWaitingSentence(enabled: boolean, qaScope: QaScope): string | null {
  const inProject = qaScope.kind === 'project';
  const iteration = useCurrentIterationViewModel({
    deliveryProjectId: inProject ? qaScope.deliveryProjectId : null,
    enabled: enabled && inProject,
  });
  return waitingFrom(iteration.current);
}

function summaryCounts(
  enabled: boolean,
  fromProject: boolean,
  projectData: ProjectMyItems,
  repositoryData: QaMyItemsResponse,
): MyQaItemsSummaryCounts {
  if (!enabled) return EMPTY_MY_QA_ITEMS_SUMMARY;
  if (fromProject) return projectMyItemsSummary(projectData);
  return repositoryMyItemsSummary(repositoryData);
}

export function useMyQaItemsSummaryViewModel(options: {
  projectId: string;
  enabled: boolean;
  qaScope: QaScope;
}): MyQaItemsSummaryViewModel {
  const { projectId, enabled, qaScope } = options;
  const inProject = qaScope.kind === 'project';
  const project = useProjectMyItemsViewModel({
    deliveryProjectId: inProject ? qaScope.deliveryProjectId : null,
    enabled: enabled && inProject,
  });
  const readRepositoryList =
    enabled &&
    qaScope.kind !== 'pending' &&
    (!inProject || project.status === 'unavailable');
  const repository = useMyQaItemsViewModel({
    projectId,
    enabled: readRepositoryList,
  });
  const waiting = useWaitingSentence(enabled, qaScope);

  const fromProject = inProject && project.status !== 'unavailable';
  const source = fromProject ? project : repository;
  const counts = summaryCounts(
    enabled,
    fromProject,
    project.data,
    repository.data,
  );
  const total = myQaItemsSummaryTotal(counts);

  return {
    status: summaryStatus(
      enabled && qaScope.kind !== 'pending',
      source.status,
      total,
      waiting,
    ),
    error: source.error,
    counts,
    total,
    destination: fromProject
      ? myQaItemsDestination(qaScope)
      : { kind: 'checklists-tab' },
    waiting,
    reload: source.reload,
  };
}
