import type { TestCase } from '@/shared/api/contracts';

export type QaAutomationStage = 'verify' | 'quality';

export type QaStageRunStatus = 'success' | 'failure' | 'running' | 'cancelled';

export type QaAutomatedSource = 'playwright' | 'unit_test' | 'bruno';

export type QaAutomatedStatus =
  'passed' | 'failed' | 'unknown' | 'not_run' | 'unlinked';

export type QaAutomatedScope = 'spec' | 'suite' | 'stage';

export type {
  QaAutomatedResultWire,
  QaRunAutomationWire,
  QaStageAutomationWire,
  QaStageTestsWire,
  QaTestFailureWire,
} from '@/shared/api/contracts';

export interface QaTestFailure {
  name: string;
  message: string;
}

export interface QaStageTests {
  total: number;
  passed: number;
  failed: number;
  failures: QaTestFailure[];
  failuresTruncated: boolean;
  passes?: string[] | null;
  cases?: TestCase[] | null;
}

export interface QaStageResult {
  stage: QaAutomationStage;
  status: QaStageRunStatus;
  runId: number;
  runUrl: string | null;
  reportedAt: string;
  tests: QaStageTests | null;
}

export interface QaRunAutomationResult {
  verify: QaStageResult | null;
  quality: QaStageResult | null;
}

export interface QaAutomatedItemResult {
  source: QaAutomatedSource;
  stage: QaAutomationStage;
  status: QaAutomatedStatus;
  scope: QaAutomatedScope;
  matchedSpec: string | null;
  failure: QaTestFailure | null;
  runId: number | null;
  runUrl: string | null;
  reportedAt: string | null;
  inferred: boolean;
}
