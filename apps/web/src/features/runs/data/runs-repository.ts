import { getRuns } from '@/features/runs/data/runs-api';

import type { RunGroup } from '../model/runs-types';

export const runsRepository = {
  async list(repoFullName?: string): Promise<RunGroup[]> {
    const res = await getRuns(repoFullName);
    return res.runs;
  },
};
