import type { RunGroup } from '@/shared/api/contracts';

export interface ReportedIdentity {
  branch: string;
  commitSha: string;
}

export function indexReportedIdentities(
  reports: readonly RunGroup[],
): ReadonlyMap<number, ReportedIdentity> {
  const index = new Map<number, ReportedIdentity>();

  for (const report of reports) {
    for (const stage of report.stages) {
      if (!Number.isFinite(stage.runId)) continue;

      if (!index.has(stage.runId)) {
        index.set(stage.runId, {
          branch: report.branch,
          commitSha: report.commitSha,
        });
      }
    }
  }

  return index;
}

function lookup(
  runId: number,
  index: ReadonlyMap<number, ReportedIdentity>,
): ReportedIdentity | undefined {
  return Number.isFinite(runId) ? index.get(runId) : undefined;
}

export function reportedBranch(
  run: { id: number; headBranch: string },
  index: ReadonlyMap<number, ReportedIdentity>,
): string {
  return lookup(run.id, index)?.branch ?? run.headBranch;
}

export function reportedCommitSha(
  run: { id: number; headSha: string },
  index: ReadonlyMap<number, ReportedIdentity>,
): string {
  return lookup(run.id, index)?.commitSha ?? run.headSha;
}
