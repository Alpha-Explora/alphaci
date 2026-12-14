import type { TestCase } from '@/shared/api/contracts';

export type QaAutomationStage = 'verify' | 'quality';

export type QaStageRunStatus = 'success' | 'failure' | 'running' | 'cancelled';

export type QaAutomatedSource = 'playwright' | 'unit_test' | 'bruno';

export type QaAutomatedStatus =
  'passed' | 'failed' | 'unknown' | 'not_run' | 'unlinked';

export type QaAutomatedScope = 'spec' | 'suite' | 'stage';

export interface QaTestFailureWire {
  name?: string;
  message?: string;
}

export interface QaStageTestsWire {
  total?: number;
  passed?: number;
  failed?: number;
  failures?: QaTestFailureWire[];
  failuresTruncated?: boolean;
  passes?: string[];
  cases?: unknown[];
}

export interface QaStageAutomationWire {
  stage?: QaAutomationStage;
  status?: QaStageRunStatus;
  runId?: number;
  runUrl?: string;
  reportedAt?: string;
  tests?: QaStageTestsWire | null;
}

export interface QaRunAutomationWire {
  verify?: QaStageAutomationWire | null;
  quality?: QaStageAutomationWire | null;
}

export interface QaAutomatedResultWire {
  source?: QaAutomatedSource;
  stage?: QaAutomationStage;
  status?: QaAutomatedStatus;
  scope?: QaAutomatedScope;
  matchedSpec?: string | null;
  failure?: QaTestFailureWire | null;
  runId?: number | null;
  runUrl?: string | null;
  reportedAt?: string | null;
  inferred?: boolean;
}

export interface QaAutomationDispatchWire {
  workflowFile?: string;
  ref?: string;
  headSha?: string;
  targetsRunCommit?: boolean;
}

export interface QaTestFailure {
  name: string;
  message: string;
}

export interface QaStageTests {
  total: number | null;
  passed: number | null;
  failed: number | null;
  failures: QaTestFailure[];
  failuresTruncated: boolean;
  passes?: string[] | null;
  cases?: TestCase[] | null;
}

export interface QaStageResult {
  stage: QaAutomationStage;
  status: QaStageRunStatus | null;
  runId: number | null;
  runUrl: string | null;
  reportedAt: string | null;
  tests: QaStageTests | null;
  reason?: string;
}

export interface QaRunAutomationResult {
  verify: QaStageResult | null;
  quality: QaStageResult | null;
}

export interface QaAutomatedItemResult {
  source: QaAutomatedSource | null;
  stage: QaAutomationStage | null;
  status: QaAutomatedStatus;
  scope: QaAutomatedScope | null;
  matchedSpec: string | null;
  failure: QaTestFailure | null;
  runId: number | null;
  runUrl: string | null;
  reportedAt: string | null;
  inferred: boolean;
}

export interface QaAutomationDispatch {
  workflowFile: string | null;
  ref: string | null;
  headSha: string | null;
  targetsRunCommit: boolean | null;
}
