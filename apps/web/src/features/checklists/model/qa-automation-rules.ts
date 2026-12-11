import {
  casesFromPasses,
  normalizeTestCases,
} from '@/features/runs/test-report';
import type { TestCase } from '@/shared/api/contracts';
import { stripAnsi } from '@/shared/ui/strip-ansi';

import type { AppRole } from '@/shared/api/contracts';

import type {
  QaAutomatedItemResult,
  QaAutomatedScope,
  QaAutomatedSource,
  QaAutomatedStatus,
  QaAutomationDispatch,
  QaAutomationStage,
  QaRunAutomationResult,
  QaStageResult,
  QaStageRunStatus,
  QaStageTests,
  QaTestFailure,
} from './qa-automation-types';
import {
  commitLabel,
  roleCanStartRun,
  shortSha,
  type QaTone,
} from './qa-run-rules';
import type { QaRun, QaRunItemStatus } from './qa-run-types';

type Loose = Record<string, unknown>;

function record(value: unknown): Loose | null {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    ? (value as Loose)
    : null;
}

function oneOf<T extends string>(
  value: unknown,
  allowed: ReadonlyArray<T>,
): T | null {
  return typeof value === 'string' &&
    (allowed as ReadonlyArray<string>).includes(value)
    ? (value as T)
    : null;
}

function text(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  return trimmed || null;
}

function count(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0
    ? Math.trunc(value)
    : null;
}

function runNumber(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

function httpUrl(value: unknown): string | null {
  const candidate = text(value);
  if (!candidate || !/^https?:\/\//i.test(candidate)) return null;
  try {
    return new URL(candidate).toString();
  } catch {
    return null;
  }
}

function isoDate(value: unknown): string | null {
  const candidate = text(value);
  return candidate && !Number.isNaN(Date.parse(candidate)) ? candidate : null;
}

const STAGES: ReadonlyArray<QaAutomationStage> = ['verify', 'quality'];
const STAGE_RUN_STATUSES: ReadonlyArray<QaStageRunStatus> = [
  'success',
  'failure',
  'running',
  'cancelled',
];
const SOURCES: ReadonlyArray<QaAutomatedSource> = [
  'playwright',
  'unit_test',
  'bruno',
];
const AUTOMATED_STATUSES: ReadonlyArray<QaAutomatedStatus> = [
  'passed',
  'failed',
  'unknown',
  'not_run',
  'unlinked',
];
const SCOPES: ReadonlyArray<QaAutomatedScope> = ['spec', 'suite', 'stage'];

export function normalizeFailure(raw: unknown): QaTestFailure | null {
  const value = record(raw);
  const name = plainText(value?.name);
  if (!value || !name) return null;
  return { name, message: plainText(value.message) ?? '' };
}

function normalizeFailures(raw: unknown): QaTestFailure[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .map(normalizeFailure)
    .filter((failure): failure is QaTestFailure => failure !== null);
}

function normalizeTests(raw: unknown): QaStageTests | null {
  const value = record(raw);
  if (!value) return null;
  return {
    total: count(value.total),
    passed: count(value.passed),
    failed: count(value.failed),
    failures: normalizeFailures(value.failures),
    failuresTruncated: value.failuresTruncated === true,
    passes: Array.isArray(value.passes)
      ? value.passes.filter((name): name is string => typeof name === 'string')
      : null,
    cases: normalizeTestCases(value.cases),
  };
}

export function stageTestCases(tests: QaStageTests | null): TestCase[] | null {
  if (!tests) return null;
  if (tests.cases && tests.cases.length > 0) return tests.cases;
  if (!tests.passes) return null;
  const failed: TestCase[] = tests.failures.map((failure) => ({
    title: failure.name,
    status: 'failed',
    error: failure.message ? { message: failure.message } : undefined,
  }));
  return [...failed, ...casesFromPasses(tests.passes)];
}

function plainText(value: unknown): string | null {
  return typeof value === 'string' ? text(stripAnsi(value)) : null;
}

function messageText(message: Loose): string | null {
  return plainText(message.title) ?? plainText(message.detail);
}

function leadMessageText(raw: unknown): string | null {
  if (!Array.isArray(raw)) return null;
  const messages = raw
    .map(record)
    .filter((message): message is Loose => message !== null);
  const lead =
    messages.find((message) => message.severity === 'error') ?? messages[0];
  return lead ? messageText(lead) : null;
}

function stageReasonOf(value: Loose): string | null {
  return leadMessageText(value.friendlyMessages) ?? plainText(value.reason);
}

function normalizeStage(
  raw: unknown,
  stage: QaAutomationStage,
): QaStageResult | null {
  const value = record(raw);
  if (!value) return null;
  const reason = stageReasonOf(value);
  return {
    stage,
    status: oneOf(value.status, STAGE_RUN_STATUSES),
    runId: runNumber(value.runId),
    runUrl: httpUrl(value.runUrl),
    reportedAt: isoDate(value.reportedAt),
    tests: normalizeTests(value.tests),
    ...(reason ? { reason } : {}),
  };
}

export function stageNoCountsLine(
  result: Pick<QaStageResult, 'status' | 'reason'>,
): {
  text: string;
  isReason: boolean;
} {
  if (result.status === 'failure' && result.reason)
    return { text: result.reason, isReason: true };
  return { text: 'No test counts reported', isReason: false };
}

export function stageMissingLine(
  stage: QaAutomationStage,
  commitSha: string | null,
  upstream: QaStageResult | null,
): string {
  const short = shortSha(commitSha);
  const on = short ? ` on ${short}` : '';
  if (stage === 'verify' && upstream?.status === 'failure') {
    const why = upstream.reason ? ` (${upstream.reason})` : '';
    return `Not run: ${stageName('quality')} failed${on} first${why}`;
  }
  return short ? `Not reported for ${short} yet` : 'Not reported yet';
}

export function normalizeRunAutomation(raw: unknown): QaRunAutomationResult {
  const value = record(raw);
  return {
    verify: normalizeStage(value?.verify, 'verify'),
    quality: normalizeStage(value?.quality, 'quality'),
  };
}

export function hasStageResults(automation: QaRunAutomationResult): boolean {
  return automation.verify !== null || automation.quality !== null;
}

export function automationStages(
  automation: QaRunAutomationResult,
): Array<{ stage: QaAutomationStage; result: QaStageResult | null }> {
  return STAGES.map((stage) => ({ stage, result: automation[stage] }));
}

export function stageResultFor(
  automation: QaRunAutomationResult,
  stage: QaAutomationStage | null,
): QaStageResult | null {
  return stage ? automation[stage] : null;
}

export function normalizeAutomatedResult(
  raw: unknown,
): QaAutomatedItemResult | null {
  const value = record(raw);
  if (!value) return null;
  return {
    source: oneOf(value.source, SOURCES),
    stage: oneOf(value.stage, STAGES),
    status: oneOf(value.status, AUTOMATED_STATUSES) ?? 'unknown',
    scope: oneOf(value.scope, SCOPES),
    matchedSpec: text(value.matchedSpec),
    failure: normalizeFailure(value.failure),
    runId: runNumber(value.runId),
    runUrl: httpUrl(value.runUrl),
    reportedAt: isoDate(value.reportedAt),
    inferred: value.inferred === true,
  };
}

export function normalizeDispatch(raw: unknown): QaAutomationDispatch {
  const value = record(raw);
  return {
    workflowFile: text(value?.workflowFile),
    ref: text(value?.ref),
    headSha: text(value?.headSha),
    targetsRunCommit:
      typeof value?.targetsRunCommit === 'boolean'
        ? value.targetsRunCommit
        : null,
  };
}

const AUTOMATED_STATUS_LABELS: Record<QaAutomatedStatus, string> = {
  passed: 'Passed',
  failed: 'Failed',
  unknown: 'Unknown',
  not_run: 'Not run',
  unlinked: 'Not linked',
};

const AUTOMATED_STATUS_TONES: Record<QaAutomatedStatus, QaTone> = {
  passed: 'success',
  failed: 'danger',
  unknown: 'neutral',
  not_run: 'neutral',
  unlinked: 'neutral',
};

const SCOPE_LABELS: Record<QaAutomatedScope, string> = {
  spec: 'This spec',
  suite: 'Whole suite',
  stage: 'Stage result',
};

const SOURCE_LABELS: Record<QaAutomatedSource, string> = {
  playwright: 'Playwright E2E',
  unit_test: 'Unit test',
  bruno: 'Bruno API',
};

const STAGE_NAMES: Record<QaAutomationStage, string> = {
  verify: 'Verify',
  quality: 'Quality',
};

const STAGE_COVERAGE: Record<QaAutomationStage, string> = {
  verify: 'browser & API tests',
  quality: 'unit tests',
};

const STAGE_RUN_LABELS: Record<QaStageRunStatus, string> = {
  success: 'Passed',
  failure: 'Failed',
  running: 'Running',
  cancelled: 'Cancelled',
};

const STAGE_RUN_TONES: Record<QaStageRunStatus, QaTone> = {
  success: 'success',
  failure: 'danger',
  running: 'brand',
  cancelled: 'neutral',
};

export function automatedStatusLabel(status: QaAutomatedStatus): string {
  return AUTOMATED_STATUS_LABELS[status] ?? 'Unknown';
}

export function isUnconfirmedPass(
  result: Pick<QaAutomatedItemResult, 'status' | 'inferred'>,
): boolean {
  return result.status === 'passed' && result.inferred;
}

export const UNCONFIRMED_PASS_LABEL = 'Passed (not confirmed)';

export const UNCONFIRMED_PASS_HINT =
  "Older pipeline: this test wasn't in the failure list, but its pass wasn't reported. Update the pipeline to confirm passes.";

export function automatedBadgeLabel(
  status: QaAutomatedStatus,
  inferred = false,
): string {
  return isUnconfirmedPass({ status, inferred })
    ? UNCONFIRMED_PASS_LABEL
    : automatedStatusLabel(status);
}

export function automatedStatusTone(status: QaAutomatedStatus): QaTone {
  return AUTOMATED_STATUS_TONES[status] ?? 'neutral';
}

export function automatedScopeLabel(
  scope: QaAutomatedScope | null,
): string | null {
  return scope ? (SCOPE_LABELS[scope] ?? null) : null;
}

export function itemScopeLabel(
  result: Pick<QaAutomatedItemResult, 'status' | 'scope'>,
): string | null {
  return result.status === 'unlinked'
    ? null
    : automatedScopeLabel(result.scope);
}

export function automatedSourceLabel(source: QaAutomatedSource | null): string {
  return source
    ? (SOURCE_LABELS[source] ?? 'Automated test')
    : 'Automated test';
}

export function stageName(stage: QaAutomationStage): string {
  return STAGE_NAMES[stage] ?? stage;
}

export function stageCoverage(stage: QaAutomationStage): string {
  return STAGE_COVERAGE[stage] ?? 'tests';
}

export function stageTitle(stage: QaAutomationStage): string {
  return `${stageName(stage)} — ${stageCoverage(stage)}`;
}

export function stageRunLabel(status: QaStageRunStatus | null): string {
  return status ? (STAGE_RUN_LABELS[status] ?? 'Unknown') : 'Unknown';
}

export function stageRunTone(status: QaStageRunStatus | null): QaTone {
  return status ? (STAGE_RUN_TONES[status] ?? 'neutral') : 'neutral';
}

export interface AutomatedSentenceContext {
  commitSha?: string | null;
  stageResult?: QaStageResult | null;
}

function stageWord(stage: QaAutomationStage | null): string {
  return stage ?? 'CI';
}

function verdictSentence(
  result: QaAutomatedItemResult,
  verb: 'passed' | 'failed',
): string {
  if (result.scope === 'spec') {
    return result.matchedSpec
      ? `Automated: ${verb} in ${result.matchedSpec}`
      : `Automated: ${verb} (this spec)`;
  }
  if (result.scope === 'suite') {
    return verb === 'passed'
      ? 'Automated: passed (whole suite green)'
      : 'Automated: failed (whole suite has failures)';
  }
  if (result.scope === 'stage')
    return `Automated: ${stageWord(result.stage)} stage ${verb}`;
  return `Automated: ${verb}`;
}

function unknownSentence(
  result: QaAutomatedItemResult,
  stageResult: QaStageResult | null,
): string {
  if (stageResult?.status === 'running') {
    return `Automated: unknown — ${stageWord(result.stage)} is still running`;
  }
  if (stageResult?.tests?.failuresTruncated)
    return 'Automated: unknown — more failures than listed';
  return 'Automated: unknown — CI could not tell for this item';
}

function notRunSentence(commitSha: string | null | undefined): string {
  const short = shortSha(commitSha);
  return short
    ? `Automated: not run for ${short} yet`
    : 'Automated: not run for this commit yet';
}

function unlinkedTestKind(
  result: Pick<QaAutomatedItemResult, 'source' | 'stage'>,
): string {
  if (result.stage === 'quality' || result.source === 'unit_test')
    return 'a unit test';
  return result.source === 'bruno' ? 'an API test' : 'a Playwright test';
}

export function unlinkedSentence(
  result: Pick<QaAutomatedItemResult, 'source' | 'stage'>,
): string {
  return `Not linked to ${unlinkedTestKind(result)}. Check this by hand.`;
}

const STAGE_CONTEXT_VERBS: Record<QaStageRunStatus, string> = {
  success: 'passed',
  failure: 'failed',
  running: 'is still running',
  cancelled: 'was cancelled',
};

export function unlinkedStageNote(
  result: Pick<QaAutomatedItemResult, 'status' | 'stage'>,
  stageResult: QaStageResult | null,
): string | null {
  if (result.status !== 'unlinked' || !result.stage || !stageResult?.status)
    return null;
  const verb = STAGE_CONTEXT_VERBS[stageResult.status] ?? stageResult.status;
  return `For context: the ${stageName(result.stage)} stage ${verb}, but no test in it is linked to this item.`;
}

export function automatedCellNote(
  result: QaAutomatedItemResult,
): string | null {
  return result.status === 'unlinked'
    ? unlinkedSentence(result)
    : automatedScopeLabel(result.scope);
}

export function automatedSentence(
  result: QaAutomatedItemResult,
  context: AutomatedSentenceContext = {},
): string {
  if (result.status === 'unlinked') return unlinkedSentence(result);
  if (isUnconfirmedPass(result))
    return `${verdictSentence(result, 'passed')} (not confirmed)`;
  if (result.status === 'passed' || result.status === 'failed') {
    return verdictSentence(result, result.status);
  }
  if (result.status === 'not_run') return notRunSentence(context.commitSha);
  return unknownSentence(result, context.stageResult ?? null);
}

export const AUTOMATED_DIFFERS_HINT =
  'Automated result differs from the recorded status';

export function automatedDiffers(
  recorded: QaRunItemStatus,
  automated: QaAutomatedStatus,
): boolean {
  return (
    (recorded === 'passed' && automated === 'failed') ||
    (recorded === 'failed' && automated === 'passed')
  );
}

export const MAX_LISTED_FAILURES = 20;

export function stageTestsLabel(tests: QaStageTests | null): string | null {
  if (!tests || tests.passed === null || tests.total === null) return null;
  return `${tests.passed} / ${tests.total} passed`;
}

export function stagePassShare(tests: QaStageTests | null): number | null {
  if (!tests || tests.passed === null || !tests.total) return null;
  return Math.min(100, Math.max(0, (tests.passed / tests.total) * 100));
}

export function listedFailures(tests: QaStageTests | null): QaTestFailure[] {
  return tests ? tests.failures.slice(0, MAX_LISTED_FAILURES) : [];
}

function unlistedCount(tests: QaStageTests): number {
  const listed = Math.min(tests.failures.length, MAX_LISTED_FAILURES);
  return Math.max(
    tests.failures.length - listed,
    (tests.failed ?? 0) - listed,
    0,
  );
}

export function unlistedFailuresNote(
  tests: QaStageTests | null,
): string | null {
  if (!tests) return null;
  const hidden = unlistedCount(tests);
  if (!tests.failuresTruncated && hidden === 0) return null;
  if (hidden === 0)
    return 'More failures than listed — open the run for the full list.';
  return `${hidden} more ${hidden === 1 ? 'failure' : 'failures'} not listed.`;
}

export function failuresToggleLabel(
  tests: QaStageTests | null,
  open: boolean,
): string | null {
  const listed = listedFailures(tests).length;
  if (listed === 0) return null;
  const verb = open ? 'Hide' : 'Show';
  const failed = tests?.failed ?? 0;
  if (failed > listed) return `${verb} ${listed} of ${failed} failures`;
  return `${verb} ${listed} ${listed === 1 ? 'failure' : 'failures'}`;
}

export function noAutomationText(
  branch: string,
  commitSha: string | null | undefined,
): string {
  return `No automated results for ${commitLabel(branch, commitSha)} yet.`;
}

export const AUTOMATION_POLL_INTERVAL_MS = 20_000;
export const AUTOMATION_POLL_WINDOW_MS = 10 * 60_000;

export function roleCanDispatch(role: AppRole | null | undefined): boolean {
  return roleCanStartRun(role);
}

export function dispatchBlockedReason(
  run: Pick<QaRun, 'status'>,
): string | null {
  return run.status === 'signed_off'
    ? 'This run is signed off, so Playwright cannot run on it until it is reopened.'
    : null;
}

export const REOPEN_TO_RUN_PLAYWRIGHT =
  'This run is signed off. Reopen it to run Playwright.';

export function dispatchConfirmation(
  dispatch: QaAutomationDispatch,
  run: Pick<QaRun, 'branch'>,
): string {
  return `Playwright started on ${dispatch.ref ?? run.branch}. Results appear here when the run reports.`;
}

function sameCommit(a: string, b: string): boolean {
  const left = a.toLowerCase();
  const right = b.toLowerCase();
  return left.startsWith(right) || right.startsWith(left);
}

function branchMoved(
  dispatch: QaAutomationDispatch,
  runSha: string | null,
): boolean {
  if (dispatch.targetsRunCommit !== null) return !dispatch.targetsRunCommit;
  return Boolean(
    dispatch.headSha && runSha && !sameCommit(dispatch.headSha, runSha),
  );
}

export function dispatchMovedWarning(
  dispatch: QaAutomationDispatch,
  run: Pick<QaRun, 'commitSha'>,
): string | null {
  if (!branchMoved(dispatch, run.commitSha ?? null)) return null;
  const runSha = shortSha(run.commitSha);
  const head = shortSha(dispatch.headSha);
  if (!head) {
    return `The branch has moved since this run started — results will attach to the newer commit, not this run's ${runSha}.`;
  }
  return `The branch has moved to ${head} — results will attach to that commit, not this run's ${runSha}.`;
}

export function verifySettledSince(
  automation: QaRunAutomationResult,
  sinceMs: number,
): boolean {
  const verify = automation.verify;
  if (!verify?.reportedAt || verify.status === 'running') return false;
  return Date.parse(verify.reportedAt) >= sinceMs;
}

export interface QaDispatchError {
  message: string;
  signIn: boolean;
  failures: string[];
}

function errorStatus(cause: unknown): number | null {
  const status = record(cause)?.status;
  return typeof status === 'number' ? status : null;
}

function errorDetails(cause: unknown): Loose | null {
  return record(record(cause)?.details);
}

function errorCode(cause: unknown): string {
  const details = errorDetails(cause);
  const code = details?.code ?? record(details?.error)?.code;
  return typeof code === 'string' ? code.toUpperCase() : '';
}

const MAX_SERVER_MESSAGE = 240;
const GENERIC_HTTP_TEXT: ReadonlySet<string> = new Set([
  'forbidden',
  'forbidden resource',
  'unauthorized',
  'conflict',
  'bad request',
  'unprocessable entity',
]);
const MAX_FAILURE_LINES = 20;
const REFUSED_FALLBACK = 'GitHub refused to start Playwright.';

function plainMessage(raw: string | null): string | null {
  if (!raw || /<\s*\/?\s*[a-z!]/i.test(raw)) return null;
  const line = raw.replace(/\s+/g, ' ').trim();
  if (!line || GENERIC_HTTP_TEXT.has(line.toLowerCase())) return null;
  return line.length > MAX_SERVER_MESSAGE
    ? `${line.slice(0, MAX_SERVER_MESSAGE - 1)}…`
    : line;
}

function errorMessage(cause: unknown): string | null {
  const message = errorDetails(cause)?.message;
  if (Array.isArray(message))
    return plainMessage(
      text(message.filter((part) => typeof part === 'string').join(' ')),
    );
  return plainMessage(text(message));
}

export function dispatchFailureLine(
  repoFullName: string | null | undefined,
  message: string | null | undefined,
): string {
  const reason = plainMessage(text(message)) ?? REFUSED_FALLBACK;
  const name = text(repoFullName)?.split('/').pop();
  return name ? `${name} — ${reason}` : reason;
}

function failureLines(cause: unknown): string[] {
  const failed = errorDetails(cause)?.failed;
  if (!Array.isArray(failed)) return [];
  return failed
    .map(record)
    .filter((entry): entry is Loose => entry !== null)
    .slice(0, MAX_FAILURE_LINES)
    .map((entry) =>
      dispatchFailureLine(text(entry.repoFullName), text(entry.message)),
    );
}

const CODE_ERRORS: Record<string, Omit<QaDispatchError, 'failures'>> = {
  GITHUB_REAUTH: {
    message:
      'GitHub needs you to sign in again before ALPHACI can start Playwright for you.',
    signIn: true,
  },
  VERIFY_WORKFLOW_MISSING: {
    message:
      "This repository has no verify workflow for ALPHACI to start. Add the verify stage to the project's workflow, then try again.",
    signIn: false,
  },
};

const STATUS_ERRORS: Record<number, string> = {
  401: 'Your session has ended. Sign in again to start Playwright.',
  404: 'This QA run no longer exists, or you no longer have access to it.',
};

const SIGNED_OFF_ERROR =
  'This run is signed off, so Playwright cannot be started on it. Reopen it first.';
const DISPATCH_FALLBACK =
  'Playwright could not be started. Try again in a moment.';

function usesServerMessage(status: number | null): boolean {
  return status === 400 || status === 403 || status === 409 || status === 422;
}

function dispatchMessage(status: number | null, cause: unknown): string {
  if (status !== null && STATUS_ERRORS[status]) return STATUS_ERRORS[status];
  if (usesServerMessage(status)) {
    const fallback =
      status === 409
        ? SIGNED_OFF_ERROR
        : status === 403
          ? REFUSED_FALLBACK
          : DISPATCH_FALLBACK;
    return errorMessage(cause) ?? fallback;
  }
  return DISPATCH_FALLBACK;
}

export function dispatchError(cause: unknown): QaDispatchError {
  const failures = failureLines(cause);
  const known = CODE_ERRORS[errorCode(cause)];
  if (known) return { ...known, failures };
  const status = errorStatus(cause);
  return {
    message: dispatchMessage(status, cause),
    signIn: status === 401,
    failures,
  };
}

export function qaSignInHref(projectId: string): string {
  return `/login?next=/projects/${encodeURIComponent(projectId)}`;
}
