import type { TestCase } from '@alphaci/api-contracts';

export type CiStageId = 'quality' | 'verify';

export type CiStageStatus = 'success' | 'failure' | 'running' | 'cancelled';

export interface CiStageTestFailure {
  name: string;
  message: string;
}

export type {
  TestCase as CiTestCase,
  TestCaseNote as CiTestCaseNote,
  TestCaseStatus as CiTestCaseStatus,
  TestCaseStep as CiTestCaseStep,
} from '@alphaci/api-contracts';

export interface CiStageTestResults {
  total: number;
  passed: number;
  failed: number;
  failures: CiStageTestFailure[];
  failuresTruncated: boolean;
  passes?: string[];
  cases?: TestCase[];
}

export interface CiStageResult {
  stage: CiStageId;
  status: CiStageStatus;
  runId: number;
  runUrl: string;
  reportedAt: string;
  tests: CiStageTestResults | null;
}

export interface CiStageResultsLookupInput {
  projectId: string;
  repoFullName: string;
  branch: string;
  commitSha: string;
  stages: CiStageId[];
}

export interface CiStageResultsLookup {
  latestStageReports(
    input: CiStageResultsLookupInput,
  ): Promise<CiStageResult[]>;
}

export const CI_STAGE_RESULTS_LOOKUP = Symbol('CiStageResultsLookup');
