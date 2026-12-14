'use client';

import { useCurrentIterationViewModel } from '../../iteration';
import { iterationNextStep } from '../../model/iteration-start-rules';
import type { CurrentIteration } from '../../model/iteration-types';
import {
  EMPTY_MY_QA_ITEMS_SUMMARY,
  myQaItemsDestination,
  myQaItemsSummaryTotal,
  projectMyItemsSummary,
  type MyQaItemsDestination,
  type MyQaItemsSummaryCounts,
} from '../../model/my-qa-items-summary-rules';
import type { QaScope } from '../../model/qa-scope';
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

export function useMyQaItemsSummaryViewModel(options: {
  enabled: boolean;
  qaScope: QaScope;
}): MyQaItemsSummaryViewModel {
  const { enabled, qaScope } = options;
  const inProject = qaScope.kind === 'project';
  const project = useProjectMyItemsViewModel({
    deliveryProjectId: inProject ? qaScope.deliveryProjectId : null,
    enabled: enabled && inProject,
  });
  const waiting = useWaitingSentence(enabled, qaScope);
  const shown = enabled && inProject && project.status !== 'unavailable';
  const counts = shown
    ? projectMyItemsSummary(project.data)
    : EMPTY_MY_QA_ITEMS_SUMMARY;
  const total = myQaItemsSummaryTotal(counts);

  return {
    status: summaryStatus(shown, project.status, total, waiting),
    error: project.error,
    counts,
    total,
    destination: myQaItemsDestination(qaScope),
    waiting,
    reload: project.reload,
  };
}
