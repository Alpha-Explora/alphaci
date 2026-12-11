import type { QaPromotionChecklist } from '../application/qa-runs/qa-promotion.contracts';
import type {
  QaHeadStatus,
  QaVerdict,
} from '../application/qa-runs/qa-runs.contracts';

export interface QaPromotionRunCandidate {
  id: string;
  status: 'open' | 'signed_off';
  activeVerdict: QaVerdict | null;
}

export interface QaPromotionChecklistCandidate {
  id: string;
  name: string;
  run: QaPromotionRunCandidate | null;
}

export interface QaPromotionGateInput {
  headSha: string | null;
  checklists: QaPromotionChecklistCandidate[];
}

export interface QaPromotionGateResult {
  checklists: QaPromotionChecklist[];
  eligible: boolean;
  reasons: string[];
}

function shortSha(sha: string): string {
  return sha.slice(0, 7);
}

function evaluateChecklist(
  candidate: QaPromotionChecklistCandidate,
  headSha: string | null,
  reasons: string[],
): QaPromotionChecklist {
  const run = candidate.run;
  const base = {
    id: candidate.id,
    name: candidate.name,
    runId: run?.id ?? null,
  };

  if (headSha === null) {
    return { ...base, verdict: null, runStatus: null, approvedForHead: false };
  }

  if (!run) {
    reasons.push(
      `"${candidate.name}": no QA run on uat @ ${shortSha(headSha)}`,
    );
    return { ...base, verdict: null, runStatus: null, approvedForHead: false };
  }

  if (run.status === 'open') {
    reasons.push(`"${candidate.name}": run not signed off yet`);
    return {
      ...base,
      verdict: null,
      runStatus: 'open',
      approvedForHead: false,
    };
  }

  if (run.activeVerdict === 'APPROVED') {
    return {
      ...base,
      verdict: 'APPROVED',
      runStatus: 'signed_off',
      approvedForHead: true,
    };
  }
  if (run.activeVerdict === 'REJECTED') {
    reasons.push(`"${candidate.name}": signed off Rejected`);
    return {
      ...base,
      verdict: 'REJECTED',
      runStatus: 'signed_off',
      approvedForHead: false,
    };
  }
  if (run.activeVerdict === 'CONDITIONAL') {
    reasons.push(
      `"${candidate.name}": signed off Conditional (only Approved counts)`,
    );
    return {
      ...base,
      verdict: 'CONDITIONAL',
      runStatus: 'signed_off',
      approvedForHead: false,
    };
  }

  reasons.push(`"${candidate.name}": signed off with no recorded verdict`);
  return {
    ...base,
    verdict: null,
    runStatus: 'signed_off',
    approvedForHead: false,
  };
}

export function evaluateQaPromotionGate(
  input: QaPromotionGateInput,
): QaPromotionGateResult {
  const reasons: string[] = [];

  if (input.headSha === null) {
    reasons.push('Could not read the uat branch head');
  }
  if (input.checklists.length === 0) {
    reasons.push('No QA checklist is shared to this project');
  }

  const checklists = input.checklists.map((candidate) =>
    evaluateChecklist(candidate, input.headSha, reasons),
  );

  const eligible =
    input.headSha !== null &&
    input.checklists.length > 0 &&
    checklists.every((checklist) => checklist.approvedForHead);

  return { checklists, eligible, reasons };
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
