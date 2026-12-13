import {
  casesFromPasses,
  normalizeTestCases,
} from '@/features/runs/test-report';
import type { TestCase } from '@/shared/api/contracts';
import { stripAnsi } from '@/shared/ui/strip-ansi';

import type { AppRole } from '@/shared/api/contracts';

import type {
  QaAutomatedItemResult,
  QaAutomatedResultWire,
  QaAutomatedScope,
  QaAutomatedStatus,
  QaAutomationStage,
  QaRunAutomationResult,
  QaRunAutomationWire,
  QaStageAutomationWire,
  QaStageResult,
  QaStageRunStatus,
  QaStageTests,
  QaStageTestsWire,
  QaTestFailure,
  QaTestFailureWire,
} from './qa-automation-types';
import { roleCanStartRun, shortSha, type QaTone } from './qa-run-rules';
import type { ProjectQaRun } from './project-run-types';

type Loose = Record<string, unknown>;

function record(value: unknown): Loose | null {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    ? (value as Loose)
    : null;
}

function text(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  return trimmed || null;
}

function httpUrl(value: string | null): string | null {
  if (!value || !/^https?:\/\//i.test(value)) return null;
  try {
    return new URL(value).toString();
  } catch {
    return null;
  }
}

const STAGES: ReadonlyArray<QaAutomationStage> = ['verify', 'quality'];

function plainText(value: string): string {
  return stripAnsi(value).trim();
}

export function normalizeFailure(wire: QaTestFailureWire): QaTestFailure {
  return { name: plainText(wire.name), message: plainText(wire.message) };
}

function normalizeTests(wire: QaStageTestsWire): QaStageTests {
  return {
    total: wire.total,
    passed: wire.passed,
    failed: wire.failed,
    failures: wire.failures.map(normalizeFailure),
    failuresTruncated: wire.failuresTruncated,
    passes: wire.passes ?? null,
    cases: wire.cases ? normalizeTestCases(wire.cases) : null,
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

function normalizeStage(
  wire: QaStageAutomationWire | null,
): QaStageResult | null {
  if (!wire) return null;
  return {
    stage: wire.stage,
    status: wire.status,
    runId: wire.runId,
    runUrl: httpUrl(wire.runUrl),
    reportedAt: wire.reportedAt,
    tests: wire.tests ? normalizeTests(wire.tests) : null,
  };
}

export function stageMissingLine(
  stage: QaAutomationStage,
  commitSha: string | null,
  upstream: QaStageResult | null,
): string {
  const short = shortSha(commitSha);
  const on = short ? ` on ${short}` : '';
  if (stage === 'verify' && upstream?.status === 'failure')
    return `Not run: ${stageName('quality')} failed${on} first`;
  return short ? `Not reported for ${short} yet` : 'Not reported yet';
}

export function normalizeRunAutomation(
  wire: QaRunAutomationWire,
): QaRunAutomationResult {
  return {
    verify: normalizeStage(wire.verify),
    quality: normalizeStage(wire.quality),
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

export function normalizeAutomatedResult(
  wire: QaAutomatedResultWire,
): QaAutomatedItemResult {
  return {
    source: wire.source,
    stage: wire.stage,
    status: wire.status,
    scope: wire.scope,
    matchedSpec: wire.matchedSpec,
    failure: wire.failure ? normalizeFailure(wire.failure) : null,
    runId: wire.runId,
    runUrl: httpUrl(wire.runUrl),
    reportedAt: wire.reportedAt,
    inferred: wire.inferred === true,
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

export function stageName(stage: QaAutomationStage): string {
  return STAGE_NAMES[stage] ?? stage;
}

export function stageCoverage(stage: QaAutomationStage): string {
  return STAGE_COVERAGE[stage] ?? 'tests';
}

export function stageRunLabel(status: QaStageRunStatus | null): string {
  return status ? (STAGE_RUN_LABELS[status] ?? 'Unknown') : 'Unknown';
}

export function stageRunTone(status: QaStageRunStatus | null): QaTone {
  return status ? (STAGE_RUN_TONES[status] ?? 'neutral') : 'neutral';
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

export function automatedCellNote(
  result: QaAutomatedItemResult,
): string | null {
  return result.status === 'unlinked'
    ? unlinkedSentence(result)
    : automatedScopeLabel(result.scope);
}

export const MAX_LISTED_FAILURES = 20;

export function stageTestsLabel(tests: QaStageTests | null): string | null {
  if (!tests) return null;
  return `${tests.passed} / ${tests.total} passed`;
}

export function stagePassShare(tests: QaStageTests | null): number | null {
  if (!tests || !tests.total) return null;
  return Math.min(100, Math.max(0, (tests.passed / tests.total) * 100));
}

export function listedFailures(tests: QaStageTests | null): QaTestFailure[] {
  return tests ? tests.failures.slice(0, MAX_LISTED_FAILURES) : [];
}

function unlistedCount(tests: QaStageTests): number {
  const listed = Math.min(tests.failures.length, MAX_LISTED_FAILURES);
  return Math.max(tests.failures.length - listed, tests.failed - listed, 0);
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

export const AUTOMATION_POLL_INTERVAL_MS = 20_000;
export const AUTOMATION_POLL_WINDOW_MS = 10 * 60_000;

export function roleCanDispatch(role: AppRole | null | undefined): boolean {
  return roleCanStartRun(role);
}

export function dispatchBlockedReason(
  run: Pick<ProjectQaRun, 'status'>,
): string | null {
  return run.status === 'signed_off'
    ? 'This run is signed off, so Playwright cannot run on it until it is reopened.'
    : null;
}

export const REOPEN_TO_RUN_PLAYWRIGHT =
  'This run is signed off. Reopen it to run Playwright.';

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
