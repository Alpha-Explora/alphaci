import type { ProjectIterationListWire } from '@/shared/api/contracts';

import type { HistoryIteration } from './iteration-types';
import { iterationDateLabel, normalizeIteration } from './iteration-rules';

export function normalizeIterationHistory(
  wire: ProjectIterationListWire,
): HistoryIteration[] {
  return wire.iterations
    .map((iteration): HistoryIteration => ({
      ...normalizeIteration(iteration),
      startedAt: iteration.startedAt,
      startedByLogin: iteration.startedBy?.login ?? null,
      signoffRunId: iteration.signoffRunId,
    }))
    .sort((a, b) => b.number - a.number);
}

export function withUsername(
  login: string,
  nameOf: (login: string) => string,
): string {
  const name = nameOf(login);
  return name === login ? login : `${name} (@${login})`;
}

export function historyMetaLabel(
  iteration: HistoryIteration,
  locale?: string,
  nameOf: (login: string) => string = String,
): string {
  const started = iterationDateLabel(iteration.startedAt, {
    withYear: true,
    locale,
  });
  const startedPart = started ? `started ${started}` : null;
  if (iteration.status === 'active')
    return ['In progress', startedPart].filter(Boolean).join(' · ');
  const delivered = iterationDateLabel(iteration.deliveredAt, {
    withYear: true,
    locale,
  });
  const by = iteration.deliveredByLogin
    ? ` by ${nameOf(iteration.deliveredByLogin)}`
    : '';
  return [`Delivered${delivered ? ` ${delivered}` : ''}${by}`, startedPart]
    .filter(Boolean)
    .join(' · ');
}

export function historyNoReportText(
  iteration: Pick<HistoryIteration, 'status' | 'signoffRunId'>,
): string | null {
  if (iteration.status === 'active') {
    return 'This version is in progress. Its requirements, progress and QA testing are on the Checklists tab.';
  }
  if (!iteration.signoffRunId)
    return 'No QA sign-off was recorded for this version.';
  return null;
}

export function historySignoffLabel(
  signoff: {
    signedBy: { login: string | null } | null;
    signedAt: string | null;
  },
  locale?: string,
  nameOf: (login: string) => string = String,
): string {
  const login = signoff.signedBy?.login;
  const by = login ? ` by ${withUsername(login, nameOf)}` : '';
  const date = iterationDateLabel(signoff.signedAt, { withYear: true, locale });
  return `Signed off${by}${date ? ` on ${date}` : ''}`;
}

export const HISTORY_EMPTY_TEXT =
  'No versions yet. Version 1 appears here once the Project has requirements.';

export const HISTORY_INTRO = 'Delivered versions are read-only.';
