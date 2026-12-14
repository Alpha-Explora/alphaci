export type StageId = 'access' | 'quality' | 'package' | 'verify';

export type StageStatus =
  | 'success'
  | 'failure'
  | 'running'
  | 'cancelled'
  | 'pending'
  | 'blocked'
  | 'stalled'
  | 'not_applicable';

export type MessageSeverity = 'info' | 'warning' | 'error' | 'success';

export interface FriendlyMessage {
  severity: MessageSeverity;
  title: string;
  detail: string;
  hint: string;
  items?: { label: string; sub?: string }[];
}

export type TestCaseStatus = 'passed' | 'failed' | 'flaky' | 'skipped';

export interface TestCaseStep {
  title: string;
  durationMs?: number;
  failed?: boolean;
}

export interface TestCaseNote {
  type: string;
  text: string;
}

export interface TestCase {
  title: string;
  file?: string;
  line?: number;
  project?: string;
  status: TestCaseStatus;
  durationMs?: number;
  retries?: number;
  description?: string;
  notes?: TestCaseNote[];
  steps?: TestCaseStep[];
  error?: { message: string; location?: string };
}

export interface SonarIssue {
  rule: string;
  severity?: string;
  type?: string;
  message: string;
  file?: string;
  line?: number;
}

export interface StageResults {
  tests?: {
    passed: number;
    failed: number;
    total: number;
    failures?: { name: string; message?: string }[];
    passes?: string[];
    cases?: TestCase[];
  };
  coverage?: { pct: number; threshold: number };
  lint?: {
    errors: number;
    warnings: number;
    issues?: {
      rule?: string;
      file?: string;
      line?: number;
      message?: string;
    }[];
  };
  security?: {
    high: number;
    critical: number;
    items?: {
      package?: string;
      id?: string;
      title?: string;
      severity?: string;
    }[];
  };
  findings?: {
    secrets?: number;
    forbiddenLicenses?: number;
    sbomComponents?: number;
    undeterminedLicenses?: number;
    secretItems?: { rule?: string; file?: string; line?: number }[];
    licenseItems?: { package?: string; version?: string; license?: string }[];
  };
  sonar?: {
    gate?: string;
    blockedBy?: string;
    failedConditions?: {
      metric: string;
      status?: string;
      actual?: string;
      threshold?: string;
    }[];
    measures?: Record<string, string>;
    issues?: SonarIssue[];
  };
}

export interface StageCheck {
  name: string;
  conclusion: string;
  startedAt?: string;
  completedAt?: string;
}

export interface StageReport {
  stage: StageId;
  status: StageStatus;
  runId: number;
  friendlyMessages: FriendlyMessage[];
  githubRunUrl: string;
  updatedAt: string;
  rawLogs: string | null;
  checks: StageCheck[];
  results?: StageResults;
}

export type RunOverallStatus =
  'success' | 'failure' | 'running' | 'cancelled' | 'partial';

export interface RunGroup {
  runId: number;
  repoFullName: string;
  branch: string;
  commitSha: string;
  startedAt: string;
  overallStatus: RunOverallStatus;
  stages: StageReport[];
}

export interface RunsResponse {
  runs: RunGroup[];
}

export type ProjectCiRunStage =
  | 'access_gate'
  | 'quality'
  | 'package'
  | 'deploy_render'
  | 'deploy_vercel'
  | 'unknown';

export type ProjectCiRunStatus = 'queued' | 'in_progress' | 'completed';

export type ProjectCiRunConclusion =
  'success' | 'failure' | 'cancelled' | 'skipped' | null;

export interface ProjectCiRun {
  id: string;
  stage: ProjectCiRunStage;
  workflowName: string;
  branch: string;
  commitSha: string | null;
  actor: string;
  status: ProjectCiRunStatus;
  conclusion: ProjectCiRunConclusion;
  createdAt: string;
  updatedAt: string;
  htmlUrl: string;
  canRerun: boolean;
}

export interface ProjectCiRunsResponse {
  enabled: boolean;
  mode: 'local_mock';
  liveGithubEnabled: boolean;
  githubActionsUrl: string;
  runs: ProjectCiRun[];
}

export interface ProjectCiRunRerunResponse {
  enabled: false;
  runId: string;
  reason: string;
}
