import type { AppRole } from '@/shared/api/contracts';

import {
  iterationDateLabel,
  iterationName,
  iterationVersionName,
  normalizeIteration,
  versionNumberText,
  type IterationNameInput,
} from './iteration-rules';
import type {
  CurrentIteration,
  IterationNextStep,
  IterationVersion,
  RevisionType,
  StartedIteration,
  StartIterationInput,
  VersionNumbers,
} from './iteration-types';
import { qaCodeMessage } from './qa-error-messages';
import { errorCode, errorStatus, record } from './wire-readers';

export const ITERATION_GOAL_MAX = 120;

const NONE: IterationNextStep = { kind: 'none' };

export function roleCanStartIteration(
  role: AppRole | null | undefined,
): boolean {
  return role === 'lead' || role === 'admin';
}

export { versionNumberText };

export function startIterationLabel(next: number | string): string {
  return `Start version ${String(next)}`;
}

type DeliveredIteration = IterationNameInput & { deliveredAt: string | null };

export function iterationDeliveredOnText(
  iteration: DeliveredIteration,
  locale?: string,
): string {
  const date = iterationDateLabel(iteration.deliveredAt, {
    withYear: true,
    locale,
  });
  return `${iterationVersionName(iteration)} was delivered${date ? ` on ${date}` : ''}.`;
}

export function waitingForNextIterationText(
  iteration: DeliveredIteration,
  locale?: string,
): string {
  const versioned =
    Boolean(iteration.version) || Boolean(iteration.versionLabel);
  const next = versioned
    ? 'the next version'
    : `version ${String(iteration.number + 1)}`;
  return `${iterationDeliveredOnText(iteration, locale)} Waiting for the Product owner to start ${next}.`;
}

export function iterationNextStep(
  current: CurrentIteration | null,
  role: AppRole | null | undefined,
  locale?: string,
): IterationNextStep {
  if (current?.iteration.status !== 'delivered') return NONE;
  if (current.canStartNext === false) {
    return {
      kind: 'waiting',
      text: waitingForNextIterationText(current.iteration, locale),
    };
  }
  if (current.canStartNext !== true || !roleCanStartIteration(role))
    return NONE;
  return {
    kind: 'start',
    nextNumber: current.iteration.number + 1,
    text: iterationDeliveredOnText(current.iteration, locale),
  };
}

export function iterationGoalError(goal: string): string | null {
  return goal.trim().length > ITERATION_GOAL_MAX
    ? `A goal is at most ${String(ITERATION_GOAL_MAX)} characters.`
    : null;
}

export function startIterationInput(
  goal: string,
  revisionType?: RevisionType,
): StartIterationInput {
  const trimmed = goal.trim();
  return {
    ...(trimmed ? { goal: trimmed } : {}),
    ...(revisionType ? { revisionType } : {}),
  };
}

export function normalizeStartedIteration(value: unknown): StartedIteration {
  const raw = record(value) ?? {};
  return { iteration: normalizeIteration(raw.iteration) };
}

export function startIterationDescription(
  nextNumber: number,
  names?: { previous: string; next: string },
): string {
  const previous = names?.previous ?? iterationName(nextNumber - 1);
  const next = names?.next ?? iterationName(nextNumber);
  return `Name what this version is for. ${next} starts with an empty checklist: ${previous}'s requirements and QA results stay with ${previous}, read-only.`;
}

export const REVISION_TYPES: ReadonlyArray<RevisionType> = [
  'patch',
  'minor',
  'major',
];

function bumped(
  previous: VersionNumbers,
  revision: RevisionType,
): VersionNumbers {
  const patch = previous.patch ?? 0;
  if (revision === 'major')
    return { major: previous.major + 1, minor: 0, patch: 0 };
  if (revision === 'minor')
    return { major: previous.major, minor: previous.minor + 1, patch: 0 };
  return { major: previous.major, minor: previous.minor, patch: patch + 1 };
}

export function nextIterationVersion(
  previous: VersionNumbers,
  revision: RevisionType,
): IterationVersion {
  const next = bumped(previous, revision);
  const patch = next.patch ?? 0;
  return {
    major: next.major,
    minor: next.minor,
    patch,
    label: `v${versionNumberText(next)}`,
  };
}

export interface RevisionOption {
  value: RevisionType;
  label: string;
  hint: string;
}

const REVISION_LABELS: Readonly<Record<RevisionType, string>> = {
  patch: 'Patch revision',
  minor: 'Minor revision',
  major: 'Major revision',
};

const REVISION_HINTS: Readonly<Record<RevisionType, string>> = {
  patch: 'Fixes only: no new features.',
  minor: 'New features on the same release line.',
  major: 'A new release line: large or breaking changes.',
};

export function revisionOptions(
  previous: VersionNumbers | null | undefined,
): RevisionOption[] {
  return REVISION_TYPES.map((value) => {
    const next = previous
      ? ` · ${nextIterationVersion(previous, value).label}`
      : '';
    return {
      value,
      label: `${REVISION_LABELS[value]}${next}`,
      hint: REVISION_HINTS[value],
    };
  });
}

const STATUS_COPY: Readonly<Record<number, string>> = {
  401: 'Your session has ended. Sign in again to start the next version.',
  403: 'Only a Product owner or admin can start the next version.',
  404: 'This Project could not be found, or this server cannot start versions yet.',
};

export function startIterationErrorMessage(cause: unknown): string {
  const byCode = qaCodeMessage(cause);
  if (byCode) return byCode;
  const status = errorStatus(cause);
  return (
    (status !== null && STATUS_COPY[status]) ||
    'The next version could not be started. Try again in a moment.'
  );
}

export function startErrorRefreshesOnClose(cause: unknown): boolean {
  return errorCode(cause) === 'ITERATION_ACTIVE';
}
