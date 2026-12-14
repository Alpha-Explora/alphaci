import type {
  FriendlyMessage,
  RunOverallStatus,
  StageCheck,
  StageId,
  StageResults,
  StageStatus,
} from '@/shared/api/contracts';

export const CI_RUN_REPORT_SCHEMA_VERSION = 'ci-run-report/v1';

export interface CiRunReportRef {
  repoFullName: string;
  branch: string;
  commitSha: string;
}

export interface CiRunReportStage {
  stage: StageId;
  status: StageStatus;
  runId: number;
  reportedAt: string | null;
  messages: FriendlyMessage[];
  checks: StageCheck[];
  results: StageResults | null;
  hasLogs: boolean;
}

export interface CiRunReportFailure {
  stage: StageId;
  severity: FriendlyMessage['severity'];
  title: string;
  detail: string;
  hint: string;
  items: Array<{ label: string; sub?: string }>;
}

export interface CiRunReportSummary {
  stages: number;
  passed: number;
  failed: number;
  inProgress: number;
  notRun: number;
}

export interface CiRunReport extends CiRunReportRef {
  schemaVersion: typeof CI_RUN_REPORT_SCHEMA_VERSION;
  generatedAt: string;
  startedAt: string;
  overallStatus: RunOverallStatus;
  summary: CiRunReportSummary;
  failures: CiRunReportFailure[];
  stages: CiRunReportStage[];
}
