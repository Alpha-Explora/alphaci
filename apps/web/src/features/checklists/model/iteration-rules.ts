import type { AppRole } from '@/shared/api/contracts';

import type {
  CoveredRepository,
  CurrentIteration,
  DeliveredRepository,
  DeliveryHow,
  IterationRef,
  IterationStatus,
  IterationVersion,
  MergeAllError,
  MergeAllErrorKind,
  MergeAllRepositoryResult,
  MergeAllResult,
  ProjectIteration,
  RevisionType,
  VersionNumbers,
} from './iteration-types';
import { QA_ERROR_MESSAGES, qaCodeMessage } from './qa-error-messages';
import { shortSha } from './qa-run-rules';
import {
  errorCode,
  errorDetails,
  errorMessage,
  errorStatus,
  oneOf,
  positiveInt,
  record,
  records,
  text,
  texts,
  type Loose,
} from './wire-readers';

const STATUSES: ReadonlyArray<IterationStatus> = ['active', 'delivered'];
const HOWS: ReadonlyArray<DeliveryHow> = ['merged', 'already_in_main'];
const REVISIONS: ReadonlyArray<RevisionType> = ['major', 'minor', 'patch'];

export function normalizeIterationRef(value: unknown): IterationRef | null {
  const raw = record(value);
  const id = text(raw?.id);
  const number = positiveInt(raw?.number);
  const status = oneOf(raw?.status, STATUSES);
  if (!id || !number || !status) return null;
  const versionLabel = text(raw?.versionLabel);
  return versionLabel
    ? { id, number, status, versionLabel }
    : { id, number, status };
}

function deliveredLogin(raw: Loose): string | null {
  return text(raw.deliveredByLogin) ?? text(record(raw.deliveredBy)?.login);
}

function wholeNumber(value: unknown): number | null {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0
    ? value
    : null;
}

export function versionNumberText(version: VersionNumbers): string {
  return `${String(version.major)}.${String(version.minor)}.${String(version.patch ?? 0)}`;
}

export function normalizeIterationVersion(
  value: unknown,
): IterationVersion | null {
  const raw = record(value);
  const major = wholeNumber(raw?.major);
  const minor = wholeNumber(raw?.minor);
  if (major === null || minor === null) return null;
  const patch = wholeNumber(raw?.patch) ?? 0;
  return {
    major,
    minor,
    patch,
    label: `v${versionNumberText({ major, minor, patch })}`,
  };
}

function versionFields(
  raw: Loose,
): Pick<ProjectIteration, 'version' | 'revisionType'> {
  const version = normalizeIterationVersion(raw.version);
  return version
    ? { version, revisionType: oneOf(raw.revisionType, REVISIONS) }
    : {};
}

export function normalizeIteration(value: unknown): ProjectIteration | null {
  const ref = normalizeIterationRef(value);
  const raw = record(value);
  if (!ref || !raw) return null;
  return {
    ...ref,
    goal: text(raw.goal),
    deliveredAt: text(raw.deliveredAt),
    deliveredByLogin: deliveredLogin(raw),
    ...versionFields(raw),
  };
}

function deliveredRepositoryFrom(raw: Loose): DeliveredRepository | null {
  const projectId = text(raw.projectId);
  const how = oneOf(raw.how, HOWS);
  if (!projectId || !how) return null;
  return {
    projectId,
    repoFullName: text(raw.repoFullName) ?? 'Repository',
    how,
    mergeSha: text(raw.mergeSha),
    prNumber: positiveInt(raw.prNumber),
  };
}

function coveredRepositoryFrom(raw: Loose): CoveredRepository | null {
  const projectId = text(raw.projectId);
  if (!projectId) return null;
  const how = oneOf(raw.how, HOWS);
  return {
    projectId,
    repoFullName: text(raw.repoFullName) ?? 'Repository',
    delivered: raw.delivered === true || how !== null,
    how,
  };
}

function present<T>(value: T | null): value is T {
  return value !== null;
}

export function normalizeCurrentIteration(
  value: unknown,
): CurrentIteration | null {
  const raw = record(value) ?? {};
  const iteration = normalizeIteration(raw.iteration);
  if (!iteration) return null;
  const canStartNext =
    typeof raw.canStartNext === 'boolean' ? raw.canStartNext : null;
  return {
    iteration,
    deliveredRepositories: records(raw.deliveredRepositories)
      .map(deliveredRepositoryFrom)
      .filter(present),
    coveredRepositories: records(raw.coveredRepositories)
      .map(coveredRepositoryFrom)
      .filter(present),
    canMergeAll: raw.canMergeAll === true,
    canStartNext,
  };
}

function mergeAllRowFrom(raw: Loose): MergeAllRepositoryResult | null {
  const projectId = text(raw.projectId);
  if (!projectId) return null;
  return {
    projectId,
    repoFullName: text(raw.repoFullName) ?? 'Repository',
    merged: raw.merged === true,
    how: oneOf(raw.how, HOWS),
    message: text(raw.message),
  };
}

export function normalizeMergeAll(value: unknown): MergeAllResult {
  const raw = record(value) ?? {};
  return {
    repositories: records(raw.repositories)
      .map(mergeAllRowFrom)
      .filter(present),
    delivered: raw.delivered === true,
    iteration: normalizeIteration(raw.iteration),
  };
}

export function iterationName(number: number): string {
  return `Version ${String(number)}`;
}

export interface IterationNameInput {
  number: number;
  version?: VersionNumbers | null;
  versionLabel?: string | null;
}

const VERSION_LABEL = /^v(\d+\.\d+(?:\.\d+)?)$/;

export function iterationVersionName(iteration: IterationNameInput): string {
  if (iteration.version)
    return `Version ${versionNumberText(iteration.version)}`;
  const fromLabel = VERSION_LABEL.exec(iteration.versionLabel ?? '')?.[1];
  return fromLabel ? `Version ${fromLabel}` : iterationName(iteration.number);
}

export interface IterationTitleInput extends IterationNameInput {
  goal?: string | null;
}

export function iterationTitle(iteration: IterationTitleInput): string {
  const goal = iteration.goal?.trim();
  const name = iterationVersionName(iteration);
  return goal ? `${name} · ${goal}` : name;
}

export function iterationDateLabel(
  iso: string | null,
  options: { withYear?: boolean; locale?: string } = {},
): string | null {
  if (!iso) return null;
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return null;
  return new Intl.DateTimeFormat(options.locale, {
    day: 'numeric',
    month: 'short',
    year: options.withYear ? 'numeric' : undefined,
  }).format(date);
}

export function iterationStatusLabel(
  iteration: Pick<ProjectIteration, 'number' | 'status' | 'deliveredAt'> &
    IterationTitleInput,
  locale?: string,
): string {
  const name = iterationTitle(iteration);
  if (iteration.status === 'active') return `${name} · Active`;
  const date = iterationDateLabel(iteration.deliveredAt, { locale });
  return date ? `${name} · Delivered ${date}` : `${name} · Delivered`;
}

export function lockedIterationNumber(
  iteration: Pick<IterationRef, 'number' | 'status'> | null | undefined,
): number | null {
  return iteration?.status === 'delivered' ? iteration.number : null;
}

export function deliveredIterationTitle(iteration: IterationNameInput): string {
  return `${iterationVersionName(iteration)} was delivered`;
}

function historyPlace(historyOnPage: boolean): string {
  return historyOnPage ? 'in Release' : 'in the Release tab of each repository';
}

export function deliveredRequirementsText(historyOnPage: boolean): string {
  return `Its Features are archived ${historyPlace(historyOnPage)}, read-only, with QA's results. The next version starts with an empty list.`;
}

export function deliveredRunText(historyOnPage: boolean): string {
  return `Its QA testing is archived ${historyPlace(historyOnPage)}, read-only, exactly as QA signed it off. The next version is tested afresh.`;
}

export function iterationLockedText(iteration: IterationNameInput): string {
  return `${iterationVersionName(iteration)} was delivered. Changes are locked.`;
}

export function deliveredBannerTitle(
  iteration: Pick<
    ProjectIteration,
    'number' | 'deliveredAt' | 'deliveredByLogin'
  > &
    IterationTitleInput,
  locale?: string,
): string {
  const date = iterationDateLabel(iteration.deliveredAt, {
    withYear: true,
    locale,
  });
  const on = date ? ` on ${date}` : '';
  const by = iteration.deliveredByLogin
    ? ` by @${iteration.deliveredByLogin}`
    : '';
  return `${iterationTitle(iteration)} delivered${on}${by}`;
}

const HOW_LABELS: Record<DeliveryHow, string> = {
  merged: 'Merged into main',
  already_in_main: 'Already in main',
};

export function deliveryHowLabel(how: DeliveryHow): string {
  return HOW_LABELS[how];
}

export function deliveredRepositoryDetail(
  repository: Pick<DeliveredRepository, 'how' | 'prNumber' | 'mergeSha'>,
): string {
  const parts = [deliveryHowLabel(repository.how)];
  if (repository.prNumber) parts.push(`PR #${String(repository.prNumber)}`);
  const sha = shortSha(repository.mergeSha);
  if (sha) parts.push(`merge commit ${sha}`);
  return parts.join(' · ');
}

export interface DeliveryRowState {
  tone: 'success' | 'neutral' | 'danger';
  label: string;
}

export function coveredRepositoryState(
  repository: Pick<CoveredRepository, 'delivered' | 'how'>,
): DeliveryRowState {
  if (!repository.delivered)
    return { tone: 'neutral', label: 'Not in main yet' };
  return {
    tone: 'success',
    label: repository.how ? deliveryHowLabel(repository.how) : 'In main',
  };
}

export function mergeAllRowState(
  row: Pick<MergeAllRepositoryResult, 'merged' | 'how'>,
): DeliveryRowState {
  if (row.how) return { tone: 'success', label: deliveryHowLabel(row.how) };
  if (row.merged) return { tone: 'success', label: HOW_LABELS.merged };
  return { tone: 'danger', label: 'Not merged' };
}

export function mergeAllFailures(
  result: Pick<MergeAllResult, 'repositories'>,
): MergeAllRepositoryResult[] {
  return result.repositories.filter(
    (row) => mergeAllRowState(row).tone === 'danger',
  );
}

export function mergeAllSummary(result: MergeAllResult): string {
  if (result.delivered) {
    return result.iteration
      ? `${iterationVersionName(result.iteration)} delivered.`
      : 'Version delivered.';
  }
  const failed = mergeAllFailures(result).length;
  if (failed === 0) return 'Every repository reached main.';
  const reached = result.repositories.length - failed;
  return `${String(reached)} of ${String(result.repositories.length)} repositories reached main. Retry merges only the rest.`;
}

function roleCanDeliver(role: AppRole | null | undefined): boolean {
  return (
    role === 'lead' || role === 'admin' || role === 'qa' || role === 'member'
  );
}

export function pendingRepositories(
  current: Pick<CurrentIteration, 'coveredRepositories'>,
): CoveredRepository[] {
  return current.coveredRepositories.filter(
    (repository) => !repository.delivered,
  );
}

export function canOfferMergeAll(
  current: CurrentIteration | null,
  role: AppRole | null | undefined,
): boolean {
  if (!current?.canMergeAll || current.iteration.status !== 'active')
    return false;
  return current.coveredRepositories.length > 1 && roleCanDeliver(role);
}

export function projectDeliveryState(
  covered: ReadonlyArray<Pick<CoveredRepository, 'delivered'>>,
): DeliveryRowState {
  const reached = covered.filter((repository) => repository.delivered).length;
  if (reached === 0) return { tone: 'neutral', label: 'Not in main yet' };
  if (reached === covered.length) return { tone: 'success', label: 'In main' };
  return {
    tone: 'neutral',
    label: 'Partly in main: Merge to main finishes it',
  };
}

export function projectMergeConfirmText(projectName: string): string {
  return `Merge ${projectName} into main with your GitHub account. The version is delivered once all of it is in main.`;
}

export function mergeAllConfirmText(
  projectName: string,
  pending: ReadonlyArray<Pick<CoveredRepository, 'repoFullName'>>,
): string {
  const names = pending.map((repository) => repository.repoFullName).join(', ');
  return `Merge uat into main in every repository of ${projectName} that is not in main yet (${names}), one after another, with your GitHub account. ALPHACI keeps going if one fails, and the version is delivered when the last one lands.`;
}

const CODE_KINDS: Record<string, MergeAllErrorKind> = {
  ITERATION_DELIVERED: 'delivered',
  QA_PROMOTION_BLOCKED: 'blocked',
  PROJECT_HAS_NO_REPOSITORIES: 'no_repositories',
  GITHUB_REAUTH: 'reauth',
};

const STATUS_KINDS: Record<number, MergeAllErrorKind> = {
  401: 'reauth',
  403: 'forbidden',
  404: 'not_found',
};

function kindOf(cause: unknown): MergeAllErrorKind {
  const byCode = CODE_KINDS[errorCode(cause)];
  if (byCode) return byCode;
  const status = errorStatus(cause);
  return (status !== null && STATUS_KINDS[status]) || 'failed';
}

const FIXED_COPY: Partial<Record<MergeAllErrorKind, string>> = {
  no_repositories: QA_ERROR_MESSAGES.PROJECT_HAS_NO_REPOSITORIES,
  forbidden: "Your role cannot merge this Project's repositories into main.",
  not_found:
    'This Project could not be found, or this server cannot merge a whole Project yet.',
};

function copyFor(kind: MergeAllErrorKind, cause: unknown): string {
  if (kind === 'delivered')
    return qaCodeMessage(cause) ?? QA_ERROR_MESSAGES.ITERATION_DELIVERED;
  if (kind === 'blocked') {
    return (
      errorMessage(cause) ??
      "QA has not signed off this Project's current uat heads as Approved, so nothing was merged."
    );
  }
  if (kind === 'reauth') {
    return errorStatus(cause) === 401
      ? 'Your session has ended. Sign in again to merge.'
      : 'GitHub needs you to sign in again before ALPHACI can merge for you.';
  }
  return (
    FIXED_COPY[kind] ??
    errorMessage(cause) ??
    'The merge could not be completed. Try again in a moment.'
  );
}

export function mergeAllError(cause: unknown): MergeAllError {
  const kind = kindOf(cause);
  return {
    kind,
    message: copyFor(kind, cause),
    reasons: kind === 'blocked' ? texts(errorDetails(cause)?.reasons) : [],
    signIn: kind === 'reauth',
  };
}

const ERROR_TITLES: Record<MergeAllErrorKind, string> = {
  delivered: 'Already delivered',
  blocked: 'Not merged — QA approval is incomplete',
  no_repositories: 'Nothing to merge',
  forbidden: 'Not merged',
  reauth: 'Sign in again to merge',
  not_found: 'Not merged',
  failed: 'Not merged',
};

export function mergeAllErrorTitle(kind: MergeAllErrorKind): string {
  return ERROR_TITLES[kind];
}

export function mergeAllErrorRefreshes(
  error: Pick<MergeAllError, 'kind'>,
): boolean {
  return (
    error.kind === 'delivered' ||
    error.kind === 'blocked' ||
    error.kind === 'no_repositories'
  );
}
