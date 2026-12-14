import type {
  QaHeadStatus,
  QaVerdict,
} from '../application/qa-runs/qa-runs.contracts';

function shortSha(sha: string): string {
  return sha.slice(0, 7);
}

export interface QaProjectGateRepository {
  projectId: string;
  repoFullName: string;
  currentSha: string | null;
}

export interface QaProjectGateRun {
  id: string;
  verdict: QaVerdict | null;
  signedAt: string;
  coverage: ReadonlyArray<{ projectId: string; headSha: string }>;
}

export interface QaProjectGateInput {
  repositories: readonly QaProjectGateRepository[];
  requirementCount: number;
  latestSignedOffRun: QaProjectGateRun | null;
  itemsNotPassed: number;
  itemsNotAccepted?: number;
  requirementsChangedAfterSignoff: boolean;
}

export interface QaProjectGateResult {
  eligible: boolean;
  reasons: string[];
  repositories: QaHeadStatus[];
  run: {
    id: string;
    verdict: QaVerdict;
    signedAt: string;
    stale: boolean;
  } | null;
}

function pluralItems(count: number): string {
  return count === 1
    ? '1 requirement item is'
    : `${String(count)} requirement items are`;
}

function repoLabel(repoFullName: string): string {
  return repoFullName.split('/').pop() || repoFullName;
}

export function evaluateProjectPromotionGate(
  input: QaProjectGateInput,
): QaProjectGateResult {
  const reasons: string[] = [];
  const run = input.latestSignedOffRun;
  const captured = new Map(
    (run?.coverage ?? []).map((row) => [row.projectId, row.headSha]),
  );

  const repositories: QaHeadStatus[] = input.repositories.map((repository) => {
    const runSha = run ? (captured.get(repository.projectId) ?? null) : null;
    const moved =
      run !== null &&
      repository.currentSha !== null &&
      runSha !== repository.currentSha;
    return {
      projectId: repository.projectId,
      repoFullName: repository.repoFullName,
      runSha,
      currentSha: repository.currentSha,
      moved,
    };
  });

  for (const repository of input.repositories) {
    if (repository.currentSha === null) {
      reasons.push(
        `Could not read the uat head of "${repoLabel(repository.repoFullName)}"`,
      );
    }
  }
  if (input.requirementCount === 0) {
    reasons.push('This Project has no QA requirements');
  }

  let stale = false;
  if (!run) {
    reasons.push('No QA run covers the current uat heads');
  } else {
    stale = repositories.some((repository) => repository.moved);
    if (run.verdict === 'REJECTED') {
      reasons.push('Latest sign-off is Rejected');
    } else if (run.verdict === 'CONDITIONAL') {
      reasons.push('Latest sign-off is Conditional (only Approved counts)');
    } else if (run.verdict === null) {
      reasons.push('Latest sign-off has no recorded verdict');
    }
    for (const repository of repositories) {
      if (!repository.moved) {
        continue;
      }
      const label = repoLabel(repository.repoFullName);
      reasons.push(
        repository.runSha === null
          ? `Project run is stale: "${label}" was added to the Project after the run`
          : `Project run is stale: "${label}" moved from ${shortSha(repository.runSha)} to ${shortSha(repository.currentSha as string)}`,
      );
    }
    if (input.itemsNotPassed > 0) {
      reasons.push(
        `${pluralItems(input.itemsNotPassed)} not passed in the signed-off QA run: a Product owner reopens the run so QA verifies them`,
      );
    }
    if (input.requirementsChangedAfterSignoff) {
      reasons.push(
        'Requirements changed after QA signed off: a Product owner reopens the run so QA verifies them',
      );
    }
    const notAccepted = input.itemsNotAccepted ?? 0;
    if (notAccepted > 0) {
      reasons.push(
        notAccepted === 1
          ? '1 item is waiting for the Product owner to pass it'
          : `${String(notAccepted)} items are waiting for the Product owner to pass them`,
      );
    }
  }

  const eligible =
    reasons.length === 0 &&
    run !== null &&
    run.verdict === 'APPROVED' &&
    !stale;

  return {
    eligible,
    reasons,
    repositories,
    run:
      run && run.verdict
        ? {
            id: run.id,
            verdict: run.verdict,
            signedAt: run.signedAt,
            stale,
          }
        : null,
  };
}
