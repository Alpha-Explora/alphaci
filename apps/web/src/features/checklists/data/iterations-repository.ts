import type {
  MergeAllResultWire,
  ProjectIterationCurrentWire,
  ProjectIterationListWire,
  StartedIterationWire,
} from '@/shared/api/contracts';
import { request } from '@/shared/api/request';

import { normalizeIterationHistory } from '../model/iteration-history-rules';
import {
  normalizeCurrentIteration,
  normalizeMergeAll,
} from '../model/iteration-rules';
import { normalizeStartedIteration } from '../model/iteration-start-rules';
import type {
  CurrentIteration,
  HistoryIteration,
  MergeAllResult,
  StartedIteration,
  StartIterationInput,
} from '../model/iteration-types';

const enc = encodeURIComponent;

function projectPath(deliveryProjectId: string): string {
  return `/delivery-projects/${enc(deliveryProjectId)}`;
}

export const iterationsRepository = {
  async current(deliveryProjectId: string): Promise<CurrentIteration> {
    return normalizeCurrentIteration(
      await request<ProjectIterationCurrentWire>(
        `${projectPath(deliveryProjectId)}/iterations/current`,
      ),
    );
  },

  async list(deliveryProjectId: string): Promise<HistoryIteration[]> {
    return normalizeIterationHistory(
      await request<ProjectIterationListWire>(
        `${projectPath(deliveryProjectId)}/iterations`,
      ),
    );
  },

  async mergeAll(deliveryProjectId: string): Promise<MergeAllResult> {
    return normalizeMergeAll(
      await request<MergeAllResultWire>(
        `${projectPath(deliveryProjectId)}/promotion/merge-all`,
        { method: 'POST' },
      ),
    );
  },

  async start(
    deliveryProjectId: string,
    input: StartIterationInput,
  ): Promise<StartedIteration> {
    return normalizeStartedIteration(
      await request<StartedIterationWire>(
        `${projectPath(deliveryProjectId)}/iterations`,
        {
          method: 'POST',
          body: JSON.stringify(input),
        },
      ),
    );
  },
};
