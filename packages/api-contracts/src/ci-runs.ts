/**
 * CI runs: what the pipeline reported, per run and per stage.
 *
 * GET /ci/runs returns RunsResponse: the runs of a repository grouped by
 * GitHub run, each with one StageReport per stage. GET /projects/:id/ci-runs
 * and GET /projects/:id/ci-runs/:runId return the project's workflow runs
 * (ProjectCiRun); POST .../ci-runs/:runId/rerun returns
 * ProjectCiRunRerunResponse.
 */

/**
 * The stages a pipeline reports, in the order they run. The API's
 * STAGE_ORDER (pipelines/ci/application/stages.ts) lists the same values and
 * fails to compile when the two differ; `stage` on workflow.ci_run_reports
 * has a CHECK constraint with them too.
 *
 * `verify` is the only one that needs a running service: the first three
 * read source.
 */
export type StageId = 'access' | 'quality' | 'package' | 'verify';

/**
 * A stage's state.
 *
 *   pending         not reached yet, and will be
 *   blocked         an earlier stage did not pass, so this one never ran
 *   stalled         the stage before it succeeded and nothing arrived: the
 *                   workflow did not start, and never will
 *   not_applicable  the pipeline does not run this stage on this branch, by
 *                   design (verify on dev, where nothing is hosted)
 */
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
  /**
   * Concrete failures, already in words: a failing test, a lint rule, a
   * vulnerable dependency. `label` names it, `sub` adds the reason or place.
   */
  items?: { label: string; sub?: string }[];
}

/** How one browser test ended. `flaky` passed on a retry. */
export type TestCaseStatus = 'passed' | 'failed' | 'flaky' | 'skipped';

/** One top-level `test.step` of a test, as Playwright recorded it. */
export interface TestCaseStep {
  title: string;
  durationMs?: number;
  failed?: boolean;
}

/** An annotation the test wrote, other than its description. */
export interface TestCaseNote {
  type: string;
  text: string;
}

/**
 * One browser test as the suite ran it: what it is, what it checks, what it
 * did and how it ended. The reporting workflow lists failures first and caps
 * the list, so fewer cases than `total` means a prefix.
 */
export interface TestCase {
  /** " > "-joined: spec file, describe blocks, test title. */
  title: string;
  file?: string;
  line?: number;
  /** The Playwright project, normally the browser. */
  project?: string;
  status: TestCaseStatus;
  durationMs?: number;
  retries?: number;
  /** The test's own `description` annotation: what it checks, in words. */
  description?: string;
  notes?: TestCaseNote[];
  steps?: TestCaseStep[];
  error?: { message: string; location?: string };
}

/** One SonarCloud issue on new code. */
export interface SonarIssue {
  rule: string;
  severity?: string;
  type?: string;
  message: string;
  file?: string;
  line?: number;
}

/**
 * The figures a stage reported, as ingest stored them. Every key is
 * optional: a stage stores only what its tools produced.
 */
export interface StageResults {
  tests?: {
    passed: number;
    failed: number;
    total: number;
    failures?: { name: string; message?: string }[];
    /**
     * Names of the tests that passed, when the pipeline reports them. Absent
     * from an older pipeline; capped, so fewer names than `passed` is a
     * prefix.
     */
    passes?: string[];
    /** Every browser test with its detail, failures first. */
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
  /**
   * Counts from gates that pass while still finding something: advisory on
   * dev, blocking on uat and main.
   */
  findings?: {
    secrets?: number;
    forbiddenLicenses?: number;
    sbomComponents?: number;
    /** Could not be determined: not forbidden, but not cleared either. */
    undeterminedLicenses?: number;
    /** Rule and location only. Never the secret value. */
    secretItems?: { rule?: string; file?: string; line?: number }[];
    licenseItems?: { package?: string; version?: string; license?: string }[];
  };
  sonar?: {
    /** `OK`, `ERROR`, or `UNKNOWN` when the gate could not be read. */
    gate?: string;
    /** A setting stopped the analysis, rather than the code failing it. */
    blockedBy?: string;
    failedConditions?: {
      metric: string;
      status?: string;
      actual?: string;
      threshold?: string;
    }[];
    measures?: Record<string, string>;
    /** The most severe issues on new code, at most 20. */
    issues?: SonarIssue[];
  };
}

/** One tool's outcome inside a stage. */
export interface StageCheck {
  name: string;
  conclusion: string;
  startedAt?: string;
  completedAt?: string;
}

export interface StageReport {
  stage: StageId;
  status: StageStatus;
  /** The GitHub run this stage executed in, for fetching its failure output. */
  runId: number;
  friendlyMessages: FriendlyMessage[];
  githubRunUrl: string;
  updatedAt: string;
  /** The failed jobs' output, or null when the stage stored none. */
  rawLogs: string | null;
  /**
   * What each tool in the stage concluded. Empty for a stage reported by a
   * pipeline older than per-tool reporting: empty means "not known", never
   * "no tools ran".
   */
  checks: StageCheck[];
  /** Absent when the stage stored no figures. */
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

/** Which pipeline step a project's workflow run belongs to. */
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

/** Rerun is not implemented: the API always answers `enabled: false`. */
export interface ProjectCiRunRerunResponse {
  enabled: false;
  runId: string;
  reason: string;
}
