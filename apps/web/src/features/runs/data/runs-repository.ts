import { getRuns } from '@/features/runs/data/runs-api';

import type { RunGroup } from '../model/runs-types';

const USE_MOCK = process.env.NEXT_PUBLIC_USE_MOCK === 'true';

const MOCK_LATENCY_MS = 600;

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export const runsRepository = {
  async list(repoFullName?: string): Promise<RunGroup[]> {
    if (USE_MOCK) {
      await sleep(MOCK_LATENCY_MS);
      const { MOCK_RUNS } = await import('./runs-mock');
      return repoFullName
        ? MOCK_RUNS.runs.filter((run) => run.repoFullName === repoFullName)
        : MOCK_RUNS.runs;
    }

    const res = await getRuns(repoFullName);
    return res.runs;
  },
};
