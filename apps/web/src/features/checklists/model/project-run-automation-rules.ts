import type { ProjectQaRunWire } from '@/shared/api/contracts';

import { normalizeRunAutomation } from './qa-automation-rules';
import type {
  ProjectDispatched,
  ProjectDispatchFailure,
  ProjectDispatchResult,
  RepositoryAutomation,
} from './project-run-types';
import { record, records, text, type Loose } from './wire-readers';

export function automationByRepositoryFrom(
  wire: ProjectQaRunWire['automationByRepository'],
): RepositoryAutomation[] {
  return wire.map((entry) => ({
    projectId: entry.projectId,
    repoFullName: entry.repoFullName,
    automation: normalizeRunAutomation(entry.automation),
  }));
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
