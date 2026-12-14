import type { RunGroup } from '@/shared/api/contracts';
import {
  PIPELINE_BRANCHES,
  isPipelineBranch,
} from '@/shared/api/pipeline-branches';

import { groupRunsByCommit, type CommitRunGroup } from './runs-by-commit';
import {
  indexReportedIdentities,
  reportedBranch,
} from './reported-run-identity';

export interface BranchRun {
  id: number;
  headBranch: string;
  headSha: string;
  createdAt: string;
}

export interface BranchRunSection<T extends BranchRun> {
  branch: string;
  commits: CommitRunGroup<T>[];
}

export function groupRunsByPipelineBranch<T extends BranchRun>(
  runs: readonly T[],
  reports: readonly RunGroup[] = [],
): BranchRunSection<T>[] {
  const identities = indexReportedIdentities(reports);

  const byBranch = new Map<string, T[]>();
  for (const run of runs) {
    const branch = reportedBranch(run, identities);
    if (!isPipelineBranch(branch)) continue;

    const bucket = byBranch.get(branch);
    if (bucket) {
      bucket.push(run);
    } else {
      byBranch.set(branch, [run]);
    }
  }

  return PIPELINE_BRANCHES.map((branch) => ({
    branch,
    commits: groupRunsByCommit(
      byBranch.get(branch) ?? [],
      reports,
      branch,
      identities,
    ),
  }));
}
