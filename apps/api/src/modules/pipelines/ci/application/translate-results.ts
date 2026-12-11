import type {
  FriendlyMessage,
  StageCheck,
  StageResults,
} from '@alphaci/api-contracts';

import type { StageId } from './stages';

export type { FriendlyMessage };

export interface CiResults extends StageResults {
  skipped?: { reason: string };
  checks?: StageCheck[];
}

type Stage = StageId;
type Conclusion = 'success' | 'failure' | 'cancelled';
type MessageItem = { label: string; sub?: string };
type TestsResult = NonNullable<CiResults['tests']>;
type LintResult = NonNullable<CiResults['lint']>;
type SecurityResult = NonNullable<CiResults['security']>;
type FailedJobKind =
  | 'lint'
  | 'typecheck'
  | 'test'
  | 'build'
  | 'publish'
  | 'security'
  | 'deployment'
  | 'schema'
  | 'targets'
  | 'promotion'
  | 'unknown';

const ESCAPE = String.fromCharCode(27);
const ANSI_SEQUENCE = new RegExp(
  String.raw`${ESCAPE}\[[0-9;?]*[ -/]*[@-~]`,
  'g',
);

export function stripAnsi(text: string): string {
  return text.replace(ANSI_SEQUENCE, '');
}

export function stripAnsiDeep<T>(value: T): T {
  if (typeof value === 'string') {
    return stripAnsi(value) as T;
  }
  if (Array.isArray(value)) {
    return value.map((entry: unknown) => stripAnsiDeep(entry)) as T;
  }
  if (typeof value === 'object' && value !== null) {
    return Object.fromEntries(
      Object.entries(value).map(([key, entry]) => [key, stripAnsiDeep(entry)]),
    ) as T;
  }
  return value;
}

function dropNullLine(text: string): string {
  return text.replace(/:null(?=\s|$)/g, '');
}

export function cleanMessages(
  messages: readonly FriendlyMessage[],
): FriendlyMessage[] {
  return messages.map((message) => ({
    ...message,
    title: stripAnsi(message.title),
    detail: stripAnsi(message.detail),
    hint: stripAnsi(message.hint),
    ...(message.items !== undefined && {
      items: message.items.map((item) => ({
        label: dropNullLine(stripAnsi(item.label)),
        ...(item.sub !== undefined && {
          sub: dropNullLine(stripAnsi(item.sub)),
        }),
      })),
    }),
  }));
}

export function reclassifyStoredFailure(
  stage: Stage,
  messages: readonly FriendlyMessage[],
  rawLogs: string | null | undefined,
): FriendlyMessage[] {
  const first = reportedFailedJobs(rawLogs ?? undefined)[0];
  if (first === undefined) {
    return [...messages];
  }

  const kind = classifyFailedJob(first, stage);
  if (kind !== 'deployment' && kind !== 'schema' && kind !== 'targets') {
    return [...messages];
  }

  const copy = FAILED_JOB_COPY[kind];
  const stale = new Set([
    FAILED_JOB_COPY.test.title,
    `GitHub job "${first}" failed`,
  ]);

  return messages.map((message) =>
    message.severity === 'error' && stale.has(message.title)
      ? { ...message, title: copy.title, hint: copy.hint }
      : message,
  );
}

export function skippedMessage(reason: string): FriendlyMessage {
  return {
    severity: 'info',
    title: 'Not run',
    detail: reason,
    hint: 'This is not a failure of the code. Once the missing piece exists, the next run tests it.',
  };
}

const ITEMS_CAP = 20;

const DEFAULT_FAILED_JOB_HINT =
  'Open the workflow logs, fix the first failed job listed below, then re-run the workflow.';

const FAILED_JOB_KIND_NEEDLES: ReadonlyArray<{
  kind: Exclude<FailedJobKind, 'unknown'>;
  needles: readonly string[];
}> = [
  {
    kind: 'publish',
    needles: ['docker', 'deploy', 'registry', 'publish', 'image'],
  },
  { kind: 'lint', needles: ['lint'] },
  { kind: 'typecheck', needles: ['type', 'tsc'] },
  { kind: 'test', needles: ['test'] },
  { kind: 'build', needles: ['build', 'package'] },
  {
    kind: 'security',
    needles: ['sonar', 'security', 'audit', 'licen', 'secret', 'sbom'],
  },
];

function isDeploymentWaitStep(step: string): boolean {
  const lower = step.toLowerCase();
  const waitFor = lower.indexOf('wait for ');
  if (waitFor >= 0 && /deploy|health|service/.test(lower.slice(waitFor + 9))) {
    return true;
  }
  return /health ?check/.test(lower);
}

const SCHEMA_STEP = /locate schema|openapi|swagger/i;

const FAILED_JOB_COPY: Record<
  Exclude<FailedJobKind, 'unknown'>,
  { title: string; hint: string }
> = {
  lint: {
    title: 'Lint check failed',
    hint: 'Run npm run lint locally, fix the reported violations, then re-run the workflow.',
  },
  typecheck: {
    title: 'Type check failed',
    hint: 'Run npm run typecheck locally, fix the reported TypeScript errors, then re-run the workflow.',
  },
  test: {
    title: 'Tests failed',
    hint: 'Run the failing test command locally, fix the first failure, then re-run the workflow.',
  },
  build: {
    title: 'Build or package step failed',
    hint: 'Run the project build locally, fix the first build error, then re-run the workflow.',
  },
  publish: {
    title: 'Image or deployment step failed',
    hint: 'This step ships the artifact rather than compiling it, so a local build will not reproduce it. Open the stage in the project view for the error output.',
  },
  security: {
    title: 'Security or code-quality check failed',
    hint: DEFAULT_FAILED_JOB_HINT,
  },
  deployment: {
    title: 'The deployment never became healthy',
    hint: 'The post-deploy tests wait for the deployed service to answer its health check, and it never did, so nothing was tested. Check the deploy step of the package stage and the hosting provider logs for a service that failed to start, then run the pipeline again.',
  },
  schema: {
    title: 'No OpenAPI document found',
    hint: 'The contract tests need an OpenAPI document and could not find one in the repository. Commit one (openapi.json or swagger.json at the service root) or publish it from the running service, then run the pipeline again.',
  },
  targets: {
    title: 'The deployed service could not be located',
    hint: 'The post-deploy tests could not work out where the service is deployed, so nothing was tested. Provision hosting for this project in ALPHACI, or restore the repository variable named in the job output, then run the pipeline again.',
  },
  promotion: {
    title: 'The promotion pull request could not be created',
    hint: 'The build and deploy passed, but the pull request into the next branch failed. The reason is listed below: usually a token that may not open pull requests, or a branch protection rule that rejected it.',
  },
};

function capItems(source: MessageItem[]): MessageItem[] {
  if (source.length <= ITEMS_CAP) {
    return source;
  }
  const overflow = source.length - ITEMS_CAP;
  return [
    ...source.slice(0, ITEMS_CAP),
    { label: `…and ${String(overflow)} more` },
  ];
}

function reportedFailedJobs(rawLogs?: string): string[] {
  if (!rawLogs) return [];

  return rawLogs
    .split(/\r?\n/)
    .map((line) => line.replace(/^Failed GitHub Actions job:\s*/i, '').trim())
    .filter((line) => line.length > 0)
    .filter((line, index, lines) => lines.indexOf(line) === index)
    .slice(0, 5);
}

function failedJobId(jobName: string): string {
  return (jobName.split(' > ')[0] ?? jobName).split(' / ')[0]!.trim();
}

function failedStepName(jobName: string): string {
  const index = jobName.indexOf(' > ');
  return index === -1 ? '' : jobName.slice(index + 3).trim();
}

function classifyFailedJob(jobName: string, stage?: Stage): FailedJobKind {
  const job = failedJobId(jobName).toLowerCase();

  const step = failedStepName(jobName);
  if (stage === 'verify' || stage === undefined) {
    if (isDeploymentWaitStep(step)) {
      return 'deployment';
    }
    if (SCHEMA_STEP.test(step)) {
      return 'schema';
    }
  }
  if (job === 'resolve-targets') {
    return 'targets';
  }
  if (job.startsWith('promote-to-')) {
    return 'promotion';
  }

  for (const rule of FAILED_JOB_KIND_NEEDLES) {
    if (rule.needles.some((needle) => job.includes(needle))) {
      return rule.kind;
    }
  }
  return 'unknown';
}

function failedJobCopy(
  kind: FailedJobKind,
  jobName: string,
  stage?: Stage,
): { title: string; hint: string } {
  if (kind === 'test' && stage === 'verify') {
    return {
      title: 'Post-deploy tests failed',
      hint: 'These tests drive the deployed service, so the failure can be the code, the deployment or its environment. The reasons listed below say which request or assertion failed.',
    };
  }
  if (kind !== 'unknown') {
    return FAILED_JOB_COPY[kind];
  }
  return {
    title: `GitHub job "${jobName}" failed`,
    hint: DEFAULT_FAILED_JOB_HINT,
  };
}

export interface CiAnnotation {
  path?: string | null;
  line?: number | null;
  title?: string | null;
  message?: string | null;
  level?: string | null;
}

function hasLine(line: unknown): line is number {
  return typeof line === 'number' && Number.isFinite(line);
}

function isWorkflowLevel(path: string | undefined | null): boolean {
  return path !== undefined && path !== null && path.startsWith('.github');
}

function annotationItems(annotations: readonly CiAnnotation[]): MessageItem[] {
  return capItems(
    annotations.map((annotation) => {
      const text = annotation.message ?? annotation.title ?? '';

      if (isWorkflowLevel(annotation.path) && text !== '') {
        return { label: text };
      }

      const where =
        annotation.path === undefined || annotation.path === null
          ? undefined
          : hasLine(annotation.line)
            ? `${annotation.path}:${String(annotation.line)}`
            : annotation.path;

      return {
        label: where ?? annotation.title ?? text,
        ...(where !== undefined && text !== '' && { sub: text }),
      };
    }),
  );
}

function advisoryAnnotationMessage(
  stage: Stage,
  conclusion: Conclusion,
  annotations: readonly CiAnnotation[],
): FriendlyMessage {
  const blocking = conclusion === 'failure';
  const count = annotations.length;
  const noun = count === 1 ? 'diagnostic' : 'diagnostics';

  return {
    severity: blocking ? 'error' : 'warning',
    title: blocking
      ? `${String(count)} more ${noun} in the ${stage} stage`
      : `${String(count)} ${noun} reported without failing this stage`,
    detail: blocking
      ? `Reported alongside the failure above.`
      : `The ${stage} stage passed. These were reported as advice on this branch.`,
    hint: blocking
      ? 'Each names the file and line it was raised on.'
      : 'Warnings are advisory on the working branch and fail the build on uat and main. Fixing them here costs nothing; leaving them blocks the promotion.',
    items: annotationItems(annotations),
  };
}

function failedJobsOf(
  rawLogs: string | undefined,
  checks: CiResults['checks'],
): string[] {
  const named = reportedFailedJobs(rawLogs);
  const seen = new Set(named.map((job) => failedJobId(job).toLowerCase()));
  const extra: string[] = [];

  for (const check of checks ?? []) {
    if (check.conclusion !== 'failure') {
      continue;
    }
    const id = failedJobId(check.name).toLowerCase();
    if (!seen.has(id)) {
      seen.add(id);
      extra.push(check.name);
    }
  }

  return [...named, ...extra];
}

function coveredJobPredicate(
  results: CiResults,
  auditFailed: boolean,
): (jobId: string) => boolean {
  const needles: string[] = [];
  if ((results.tests?.failed ?? 0) > 0) needles.push('test');
  if ((results.lint?.errors ?? 0) > 0) needles.push('lint');
  if (
    (results.security?.critical ?? 0) > 0 ||
    ((results.security?.high ?? 0) > 0 && auditFailed)
  ) {
    needles.push('audit', 'security');
  }
  if ((results.findings?.secrets ?? 0) > 0) needles.push('secret');
  if ((results.findings?.forbiddenLicenses ?? 0) > 0) needles.push('licen');
  if (
    results.sonar?.gate === 'ERROR' ||
    results.sonar?.blockedBy === 'automatic-analysis'
  ) {
    needles.push('sonar');
  }

  return (jobId) => {
    const id = jobId.toLowerCase();
    return needles.some((needle) => id.includes(needle));
  };
}

function otherFailedJobsMessage(
  stage: Stage,
  jobs: readonly string[],
): FriendlyMessage {
  const first = jobs[0]!;
  const copy = failedJobCopy(classifyFailedJob(first, stage), first, stage);
  const single = jobs.length === 1;

  return {
    severity: 'error',
    title: single ? copy.title : `${String(jobs.length)} other jobs failed`,
    detail: single
      ? 'This job failed as well, and nothing above accounts for it.'
      : `${String(jobs.length)} more jobs failed in the ${stage} stage, and nothing above accounts for them.`,
    hint: single ? copy.hint : DEFAULT_FAILED_JOB_HINT,
    items: capItems(jobs.map((job) => ({ label: job }))),
  };
}

function unreportedFailureMessage(
  stage: Stage,
  failedJobs: readonly string[],
  annotations: readonly CiAnnotation[] = [],
): FriendlyMessage {
  if (annotations.length > 0) {
    const copy =
      failedJobs.length > 0
        ? failedJobCopy(
            classifyFailedJob(failedJobs[0]!, stage),
            failedJobs[0]!,
            stage,
          )
        : {
            title: `The ${stage} stage reported errors`,
            hint: DEFAULT_FAILED_JOB_HINT,
          };
    return {
      severity: 'error',
      title: copy.title,
      detail: `GitHub reported ${annotations.length === 1 ? '1 error' : `${String(annotations.length)} errors`} in the ${stage} stage.`,
      hint: copy.hint,
      items: annotationItems(annotations),
    };
  }

  if (failedJobs.length > 0) {
    const firstJob = failedJobs[0]!;
    const copy = failedJobCopy(
      classifyFailedJob(firstJob, stage),
      firstJob,
      stage,
    );
    return {
      severity: 'error',
      title: copy.title,
      detail: `GitHub reported ${failedJobs.length === 1 ? 'this failed job' : `${String(failedJobs.length)} failed jobs`} for the ${stage} stage.`,
      hint: copy.hint,
      items: failedJobs.map((job) => ({ label: job })),
    };
  }

  const fallback: Record<Stage, FriendlyMessage> = {
    access: {
      severity: 'error',
      title: 'Access check failed before diagnostics were reported',
      detail:
        'GitHub confirmed the access workflow failed, but it did not provide the failing job or error output.',
      hint: 'Open the workflow logs. Check ALPHACI_TOKEN and GitHub App access to this repository, fix the first failed step, then re-run.',
    },
    quality: {
      severity: 'error',
      title: 'Quality check failed before diagnostics were reported',
      detail:
        'GitHub confirmed the quality workflow failed, but it did not provide test, lint, typecheck, or scan output.',
      hint: 'Open the workflow logs, fix the first failed quality step, then re-run. Updated ALPHACI workflows report the failed job here automatically.',
    },
    package: {
      severity: 'error',
      title: 'Build or package check failed before diagnostics were reported',
      detail:
        'GitHub confirmed the package workflow failed, but it did not provide the failed build step or error output.',
      hint: 'Open the workflow logs, fix the first failed build or package step, then re-run the workflow.',
    },
    verify: {
      severity: 'error',
      title: 'The deployed service failed its API checks',
      detail:
        'GitHub confirmed the verify workflow failed, but it did not provide the failing request or assertion.',
      hint: 'Check the deployment answered at all before reading the code: an environment that never started fails every request the same way. The uploaded results file lists each request and assertion.',
    },
  };

  return fallback[stage];
}

function toTestFailureItem(
  failure: NonNullable<TestsResult['failures']>[number],
): MessageItem {
  return {
    label: failure.name,
    ...(failure.message !== undefined && { sub: failure.message }),
  };
}

function pushTestMessages(
  messages: FriendlyMessage[],
  tests: TestsResult,
  conclusion: Conclusion,
): void {
  if (tests.failed > 0) {
    const base: FriendlyMessage = {
      severity: 'error',
      title: `${String(tests.failed)} test(s) failed`,
      detail: `${String(tests.failed)} of ${String(tests.total)} tests failed.`,
      hint: 'Check the GitHub Actions output for failing test details.',
    };

    if (tests.failures !== undefined && tests.failures.length > 0) {
      messages.push({
        ...base,
        items: capItems(tests.failures.map(toTestFailureItem)),
      });
    } else {
      messages.push(base);
    }
    return;
  }

  if (conclusion === 'success') {
    messages.push({
      severity: 'success',
      title: 'All tests passed',
      detail: `${String(tests.passed)} test(s) passed.`,
      hint: '',
    });
  }
}

function toLintIssueItem(
  issue: NonNullable<LintResult['issues']>[number],
): MessageItem {
  const label = issue.rule ?? 'lint';
  const filePart = issue.file ?? '';
  const linePart = hasLine(issue.line) ? `:${String(issue.line)}` : '';
  const sub = `${filePart}${linePart}`;
  return {
    label,
    ...(sub !== '' && { sub }),
  };
}

function pushLintMessages(messages: FriendlyMessage[], lint: LintResult): void {
  if (lint.errors > 0) {
    const base: FriendlyMessage = {
      severity: 'error',
      title: `${String(lint.errors)} lint error(s)`,
      detail: `${String(lint.errors)} lint errors found.`,
      hint: 'Run `npm run lint -- --fix` to auto-fix issues.',
    };

    if (lint.issues !== undefined && lint.issues.length > 0) {
      messages.push({
        ...base,
        items: capItems(lint.issues.map(toLintIssueItem)),
      });
    } else {
      messages.push(base);
    }
    return;
  }

  if (lint.warnings > 0) {
    messages.push({
      severity: 'warning',
      title: `${String(lint.warnings)} lint warning(s)`,
      detail: `${String(lint.warnings)} lint warnings found. No errors.`,
      hint: 'Consider fixing lint warnings to keep the codebase clean.',
    });
  }
}

function toSecurityItem(
  item: NonNullable<SecurityResult['items']>[number],
): MessageItem {
  const label = item.package ?? item.id ?? 'vulnerability';
  const parts: string[] = [];
  if (item.severity !== undefined) parts.push(item.severity);
  if (item.title !== undefined) parts.push(item.title);
  const sub = parts.join(' — ');
  return {
    label,
    ...(sub !== '' && { sub }),
  };
}

type FindingsResult = NonNullable<CiResults['findings']>;

function pushFindingsMessages(
  messages: FriendlyMessage[],
  findings: FindingsResult,
  conclusion: Conclusion,
): void {
  const blocking = conclusion === 'failure';

  const secrets = findings.secrets ?? 0;
  if (secrets > 0) {
    const items = findings.secretItems ?? [];

    messages.push({
      severity: blocking ? 'error' : 'warning',
      title: `${String(secrets)} committed secret(s)`,
      detail: blocking
        ? `${String(secrets)} secret(s) were found in the working tree.`
        : `${String(secrets)} secret(s) were found. Not blocking on this branch.`,
      hint: 'Rotate each secret first — deleting the line does not revoke a credential that has already been pushed — then remove it from the code and use a repository secret.',
      ...(items.length > 0 && {
        items: capItems(
          items.map((item) => ({
            label:
              item.file === undefined
                ? (item.rule ?? 'secret')
                : hasLine(item.line)
                  ? `${item.file}:${String(item.line)}`
                  : item.file,
            ...(item.rule !== undefined && { sub: item.rule }),
          })),
        ),
      }),
    });
  }

  const forbidden = findings.forbiddenLicenses ?? 0;
  if (forbidden > 0) {
    const items = findings.licenseItems ?? [];

    messages.push({
      severity: blocking ? 'error' : 'warning',
      title: `${String(forbidden)} package(s) under a forbidden licence`,
      detail: blocking
        ? `${String(forbidden)} dependency licence(s) are not permitted.`
        : `${String(forbidden)} dependency licence(s) are not permitted. Not blocking on this branch.`,
      hint: 'Replace the package, or record an exception, before promoting to uat.',
      ...(items.length > 0 && {
        items: capItems(
          items.map((item) => ({
            label: `${item.package ?? 'unknown'}${
              item.version === undefined ? '' : `@${item.version}`
            }`,
            ...(item.license !== undefined && { sub: item.license }),
          })),
        ),
      }),
    });
  }

  const undetermined = findings.undeterminedLicenses ?? 0;
  if (undetermined > 0) {
    messages.push({
      severity: 'info',
      title: `${String(undetermined)} package licence(s) could not be determined`,
      detail:
        'These are not forbidden. The scanner could not read a licence for them.',
      hint: 'Check them by hand if your policy requires every dependency to be cleared. A package that declares no licence is not the same as one that permits use.',
    });
  }
}

type SonarResult = NonNullable<CiResults['sonar']>;

function pushSonarMessages(
  messages: FriendlyMessage[],
  sonar: SonarResult,
): void {
  if (sonar.blockedBy === 'automatic-analysis') {
    messages.push({
      severity: 'error',
      title: 'SonarCloud is set to analyse this project itself',
      detail:
        'Automatic Analysis is enabled for this project, and SonarCloud refuses to run a CI analysis alongside it. The code was not analysed.',
      hint: "In SonarCloud open this project, then Administration > Analysis Method, and unselect 'Enabled for this project'. Keep the CI analysis: Automatic Analysis cannot read a coverage report, so the coverage gate would stop meaning anything.",
    });
    return;
  }

  if (sonar.gate === 'ERROR') {
    const conditions = sonar.failedConditions ?? [];

    messages.push({
      severity: 'error',
      title: 'SonarCloud quality gate failed',
      detail:
        conditions.length > 0
          ? `${String(conditions.length)} quality gate condition(s) were not met.`
          : 'SonarCloud rejected the analysis against its quality gate.',
      hint: 'Fix the conditions listed below. Each shows the value reached and the value required.',
      ...(conditions.length > 0 && {
        items: capItems(
          conditions.map((condition) => ({
            label: `${condition.metric}: ${condition.actual ?? 'unknown'}`,
            ...(condition.threshold !== undefined && {
              sub: `required ${condition.threshold}`,
            }),
          })),
        ),
      }),
    });
  }

  if (sonar.gate === 'UNKNOWN') {
    messages.push({
      severity: 'warning',
      title: 'SonarCloud quality gate could not be read',
      detail:
        'The analysis ran, but its quality gate result could not be retrieved.',
      hint: 'Treat this stage as unverified by SonarCloud rather than as passing it. Check the SonarCloud token and the project key.',
    });
  }

  const measures = sonar.measures;
  if (measures === undefined) {
    return;
  }

  const counted: { key: string; label: string }[] = [
    { key: 'bugs', label: 'bug(s)' },
    { key: 'vulnerabilities', label: 'vulnerability(s)' },
    { key: 'security_hotspots', label: 'security hotspot(s)' },
    { key: 'code_smells', label: 'code smell(s)' },
  ];

  const found = counted
    .map(({ key, label }) => ({ label, value: Number(measures[key] ?? '0') }))
    .filter((entry) => Number.isFinite(entry.value) && entry.value > 0);

  if (found.length > 0) {
    messages.push({
      severity: sonar.gate === 'ERROR' ? 'warning' : 'info',
      title: 'SonarCloud findings',
      detail: found
        .map((entry) => `${String(entry.value)} ${entry.label}`)
        .join(', '),
      hint: 'These do not necessarily fail the gate. The gate decides on new code; these are the totals for the project.',
    });
  }
}

function pushSecurityMessages(
  messages: FriendlyMessage[],
  security: SecurityResult,
  auditFailed: boolean,
): void {
  if (security.critical > 0) {
    const base: FriendlyMessage = {
      severity: 'error',
      title: `${String(security.critical)} critical vulnerability(s)`,
      detail: `${String(security.critical)} critical security vulnerability(s) found.`,
      hint: 'Upgrade the packages listed below to a version without the advisory.',
    };

    if (security.items !== undefined && security.items.length > 0) {
      const raw = security.items
        .filter((item) => item.severity === 'critical')
        .map(toSecurityItem);
      const source = raw.length > 0 ? raw : security.items.map(toSecurityItem);
      messages.push({ ...base, items: capItems(source) });
    } else {
      messages.push(base);
    }
    return;
  }

  if (security.high > 0) {
    const base: FriendlyMessage = {
      severity: auditFailed ? 'error' : 'warning',
      title: `${String(security.high)} high-severity vulnerability(s)`,
      detail: `${String(security.high)} high-severity vulnerability(s) found.`,
      hint: 'Upgrade the packages listed below to a version without the advisory.',
    };

    if (security.items !== undefined && security.items.length > 0) {
      messages.push({
        ...base,
        items: capItems(security.items.map(toSecurityItem)),
      });
    } else {
      messages.push(base);
    }
  }
}

export function translateResults(
  stage: Stage,
  conclusion: Conclusion,
  results: CiResults,
  rawLogs?: string,
  annotations: readonly CiAnnotation[] = [],
): FriendlyMessage[] {
  const messages: FriendlyMessage[] = [];

  if (conclusion === 'cancelled') {
    messages.push({
      severity: 'info',
      title: 'Stage was cancelled',
      detail: 'The CI stage was cancelled before completing.',
      hint: 'Re-run the workflow when ready.',
    });
    return messages;
  }

  if (results.skipped !== undefined) {
    return cleanMessages([skippedMessage(results.skipped.reason)]);
  }

  const { tests, coverage, lint, security, sonar, findings } = results;

  if (tests !== undefined) {
    pushTestMessages(messages, tests, conclusion);
  }

  if (coverage !== undefined && coverage.pct < coverage.threshold) {
    messages.push({
      severity: 'warning',
      title: 'Coverage below threshold',
      detail: `${String(coverage.pct)}% coverage but requires ${String(coverage.threshold)}%.`,
      hint: 'Add more tests to bring coverage up to the required threshold.',
    });
  }

  if (lint !== undefined) {
    pushLintMessages(messages, lint);
  }

  const failedJobs = failedJobsOf(rawLogs, results.checks);
  const auditFailed = failedJobs.some((job) =>
    /audit|security/.test(failedJobId(job).toLowerCase()),
  );

  if (security !== undefined) {
    pushSecurityMessages(messages, security, auditFailed);
  }

  if (findings !== undefined) {
    pushFindingsMessages(messages, findings, conclusion);
  }

  if (sonar !== undefined) {
    pushSonarMessages(messages, sonar);
  }

  const alreadyExplained = messages.some(
    (message) => message.severity === 'error',
  );

  if (conclusion === 'failure' && !alreadyExplained) {
    messages.unshift(unreportedFailureMessage(stage, failedJobs, annotations));
  }

  if (
    conclusion === 'failure' &&
    (alreadyExplained || annotations.length > 0)
  ) {
    const covered = coveredJobPredicate(results, auditFailed);
    const uncovered = failedJobs.filter((job) => !covered(failedJobId(job)));
    if (uncovered.length > 0) {
      messages.push(otherFailedJobsMessage(stage, uncovered));
    }
  }

  if (
    !(conclusion === 'failure' && !alreadyExplained) &&
    annotations.length > 0
  ) {
    messages.push(advisoryAnnotationMessage(stage, conclusion, annotations));
  }

  return cleanMessages(messages);
}
