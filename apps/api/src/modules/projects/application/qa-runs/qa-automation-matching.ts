import type { QaChecklistVerificationType } from '../qa-checklists/qa-checklists.contracts';
import type {
  QaAutomatedResult,
  QaAutomationFailure,
  QaAutomationItemStatus,
  QaAutomationSource,
  QaAutomationTestResults,
  QaRunAutomation,
  QaStageAutomation,
} from './qa-runs.contracts';

export interface QaAutomationMatchableItem {
  verificationType: QaChecklistVerificationType;
  testIdentifier: string | null;
}

function deriveItemSpecFile(testIdentifier: string): string {
  const arrowIndex = testIdentifier.indexOf(' › ');
  const angleIndex = testIdentifier.indexOf(' > ');
  const candidates = [arrowIndex, angleIndex].filter((index) => index >= 0);
  if (candidates.length === 0) {
    return testIdentifier.trim();
  }
  const cutAt = Math.min(...candidates);
  return testIdentifier.slice(0, cutAt).trim();
}

function deriveFailureSpecFile(failureName: string): string {
  const cutAt = failureName.indexOf(' > ');
  return (cutAt === -1 ? failureName : failureName.slice(0, cutAt)).trim();
}

function normalizeSpecPath(path: string): string {
  const forwardSlashes = path.replace(/\\/g, '/');
  return forwardSlashes.startsWith('./')
    ? forwardSlashes.slice(2)
    : forwardSlashes;
}

function specFilesMatch(a: string, b: string): boolean {
  if (a === b) {
    return true;
  }
  return a.endsWith(`/${b}`) || b.endsWith(`/${a}`);
}

function stageLevelStatus(
  stageStatus: QaStageAutomation['status'],
): QaAutomationItemStatus {
  if (stageStatus === 'running' || stageStatus === 'cancelled') {
    return 'unknown';
  }
  return stageStatus === 'success' ? 'passed' : 'failed';
}

function baseResult(
  source: QaAutomationSource,
  stage: QaStageAutomation['stage'],
  report: QaStageAutomation | null,
): Omit<QaAutomatedResult, 'status' | 'scope' | 'matchedSpec' | 'failure'> {
  return {
    source,
    stage,
    runId: report?.runId ?? null,
    runUrl: report?.runUrl ?? null,
    reportedAt: report?.reportedAt ?? null,
  };
}

function matchStageLevel(
  source: QaAutomationSource,
  report: QaStageAutomation | null,
): QaAutomatedResult {
  const stage = source === 'unit_test' ? 'quality' : 'verify';
  const base = baseResult(source, stage, report);
  if (!report) {
    return {
      ...base,
      status: 'not_run',
      scope: 'stage',
      matchedSpec: null,
      failure: null,
    };
  }
  if (report.status === 'running' || report.status === 'cancelled') {
    return {
      ...base,
      status: 'unknown',
      scope: 'stage',
      matchedSpec: null,
      failure: null,
    };
  }
  return {
    ...base,
    status: stageLevelStatus(report.status),
    scope: 'stage',
    matchedSpec: null,
    failure: null,
  };
}

function deriveItemTestTitle(testIdentifier: string): string | null {
  const normalized = testIdentifier.replace(/ › /g, ' > ');
  const cutAt = normalized.indexOf(' > ');
  if (cutAt === -1) {
    return null;
  }
  const title = normalized
    .slice(cutAt + 3)
    .replace(/\s+/g, ' ')
    .trim();
  return title === '' ? null : title;
}

function deriveReportedTitle(name: string): string {
  const cutAt = name.indexOf(' > ');
  return cutAt === -1
    ? ''
    : name
        .slice(cutAt + 3)
        .replace(/\s+/g, ' ')
        .trim();
}

function nameIsItemTest(
  reportedName: string,
  itemFile: string,
  itemTitle: string,
): boolean {
  if (
    !specFilesMatch(
      normalizeSpecPath(deriveFailureSpecFile(reportedName)),
      itemFile,
    )
  ) {
    return false;
  }
  const title = deriveReportedTitle(reportedName);
  return title === itemTitle || title.endsWith(` > ${itemTitle}`);
}

function matchPlaywrightConfirmed(
  base: ReturnType<typeof baseResult>,
  tests: QaAutomationTestResults,
  passes: string[],
  testIdentifier: string,
): QaAutomatedResult {
  const itemFile = normalizeSpecPath(deriveItemSpecFile(testIdentifier));
  const itemTitle = deriveItemTestTitle(testIdentifier);
  const inItemFile = (name: string): boolean =>
    specFilesMatch(normalizeSpecPath(deriveFailureSpecFile(name)), itemFile);

  const asFailure = (failure: QaAutomationFailure): QaAutomatedResult => ({
    ...base,
    status: 'failed',
    scope: 'spec',
    matchedSpec: itemFile,
    failure: { name: failure.name, message: failure.message },
  });
  const passedResult = (): QaAutomatedResult => ({
    ...base,
    status: 'passed',
    scope: 'spec',
    matchedSpec: itemFile,
    failure: null,
  });

  if (itemTitle !== null) {
    const exactFailure = tests.failures.find((failure) =>
      nameIsItemTest(failure.name, itemFile, itemTitle),
    );
    if (exactFailure) {
      return asFailure(exactFailure);
    }
    if (passes.some((name) => nameIsItemTest(name, itemFile, itemTitle))) {
      return passedResult();
    }
  }

  const fileFailure = tests.failures.find((failure) =>
    inItemFile(failure.name),
  );
  if (fileFailure) {
    return asFailure(fileFailure);
  }

  const failuresIncomplete = tests.failuresTruncated;
  const passesIncomplete = passes.length < tests.passed;

  if (passes.some(inItemFile)) {
    return failuresIncomplete
      ? {
          ...base,
          status: 'unknown',
          scope: 'spec',
          matchedSpec: itemFile,
          failure: null,
        }
      : passedResult();
  }

  return {
    ...base,
    status: failuresIncomplete || passesIncomplete ? 'unknown' : 'not_run',
    scope: 'spec',
    matchedSpec: itemFile,
    failure: null,
  };
}

function matchPlaywright(
  testIdentifier: string | null,
  report: QaStageAutomation | null,
): QaAutomatedResult {
  const base = baseResult('playwright', 'verify', report);

  if (!report) {
    return {
      ...base,
      status: 'not_run',
      scope: 'stage',
      matchedSpec: null,
      failure: null,
    };
  }
  if (report.status === 'running' || report.status === 'cancelled') {
    return {
      ...base,
      status: 'unknown',
      scope: 'stage',
      matchedSpec: null,
      failure: null,
    };
  }

  if (!testIdentifier?.trim()) {
    return {
      ...base,
      status: 'unlinked',
      scope: 'stage',
      matchedSpec: null,
      failure: null,
    };
  }

  const tests = report.tests;
  if (!tests || tests.total === 0) {
    return {
      ...base,
      status: stageLevelStatus(report.status),
      scope: 'stage',
      matchedSpec: null,
      failure: null,
    };
  }

  if (tests.passes !== undefined) {
    return matchPlaywrightConfirmed(base, tests, tests.passes, testIdentifier);
  }

  const itemFile = normalizeSpecPath(deriveItemSpecFile(testIdentifier));
  const match = tests.failures.find((failure) =>
    specFilesMatch(
      normalizeSpecPath(deriveFailureSpecFile(failure.name)),
      itemFile,
    ),
  );

  if (match) {
    const failure: QaAutomationFailure = {
      name: match.name,
      message: match.message,
    };
    return {
      ...base,
      status: 'failed',
      scope: 'spec',
      matchedSpec: itemFile,
      failure,
    };
  }

  if (tests.failed === 0) {
    return {
      ...base,
      status: 'passed',
      scope: 'suite',
      matchedSpec: null,
      failure: null,
      inferred: true,
    };
  }

  if (!tests.failuresTruncated) {
    return {
      ...base,
      status: 'passed',
      scope: 'spec',
      matchedSpec: itemFile,
      failure: null,
      inferred: true,
    };
  }

  return {
    ...base,
    status: 'unknown',
    scope: 'suite',
    matchedSpec: null,
    failure: null,
  };
}

export function matchAutomatedResult(
  item: QaAutomationMatchableItem,
  automation: QaRunAutomation,
): QaAutomatedResult | null {
  switch (item.verificationType) {
    case 'manual':
      return null;
    case 'playwright':
      return matchPlaywright(item.testIdentifier, automation.verify);
    case 'bruno':
      return matchStageLevel('bruno', automation.verify);
    case 'unit_test':
      return matchStageLevel('unit_test', automation.quality);
  }
}
