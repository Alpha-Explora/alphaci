import type { PullRequestSummary } from '@/shared/api/contracts';

export type PullRequestState = 'open' | 'draft' | 'merged' | 'closed';

type StateFields = Pick<PullRequestSummary, 'merged' | 'state' | 'draft'>;

export function pullRequestState(pr: StateFields): PullRequestState {
  if (pr.merged) return 'merged';
  if (pr.state === 'closed') return 'closed';
  return pr.draft ? 'draft' : 'open';
}

export const STATE_LABELS: Readonly<Record<PullRequestState, string>> = {
  open: 'Open',
  draft: 'Draft',
  merged: 'Merged',
  closed: 'Closed',
};

export function filesLabel(count: number): string {
  return count === 1 ? '1 file changed' : `${String(count)} files changed`;
}

export function changeTotals(
  files: ReadonlyArray<{ additions: number; deletions: number }>,
): { additions: number; deletions: number } {
  return files.reduce(
    (sum, file) => ({
      additions: sum.additions + file.additions,
      deletions: sum.deletions + file.deletions,
    }),
    { additions: 0, deletions: 0 },
  );
}
