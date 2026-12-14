import { normalizeRunAutomation } from './qa-automation-rules';
import type { QaRunAutomationResult } from './qa-automation-types';
import type {
  ProjectDispatched,
  ProjectDispatchFailure,
  ProjectDispatchResult,
  RepositoryAutomation,
} from './project-run-types';
import { record, records, text, type Loose } from './wire-readers';

export function projectRunAutomationFrom(
  raw: Loose,
): QaRunAutomationResult | null {
  return 'automation' in raw ? normalizeRunAutomation(raw.automation) : null;
}

function repositoryAutomationFrom(value: Loose): RepositoryAutomation | null {
  const projectId = text(value.projectId);
  const repoFullName = text(value.repoFullName);
  if (!projectId || !repoFullName) return null;
  return {
    projectId,
    repoFullName,
    automation: normalizeRunAutomation(value.automation),
  };
}

export function automationByRepositoryFrom(
  raw: Loose,
): RepositoryAutomation[] | null {
  if (!Array.isArray(raw.automationByRepository)) return null;
  return records(raw.automationByRepository)
    .map(repositoryAutomationFrom)
    .filter((entry): entry is RepositoryAutomation => entry !== null);
}

function dispatchedFrom(value: Loose): ProjectDispatched | null {
  const projectId = text(value.projectId);
  if (!projectId) return null;
  return {
    projectId,
    repoFullName: text(value.repoFullName) ?? projectId,
    ref: text(value.ref),
    headSha: text(value.headSha),
    targetsRunCommit:
      typeof value.targetsRunCommit === 'boolean'
        ? value.targetsRunCommit
        : null,
  };
}

const FAILURE_FALLBACK = 'Playwright could not be started in this repository.';

function failureFrom(value: Loose): ProjectDispatchFailure | null {
  const projectId = text(value.projectId);
  if (!projectId) return null;
  return {
    projectId,
    repoFullName: text(value.repoFullName) ?? projectId,
    code: text(value.code),
    message: text(value.message) ?? FAILURE_FALLBACK,
  };
}

export function normalizeProjectDispatch(
  value: unknown,
): ProjectDispatchResult {
  const raw = record(value) ?? {};
  return {
    dispatched: records(raw.dispatched)
      .map(dispatchedFrom)
      .filter((entry): entry is ProjectDispatched => entry !== null),
    failed: records(raw.failed)
      .map(failureFrom)
      .filter((entry): entry is ProjectDispatchFailure => entry !== null),
  };
}
