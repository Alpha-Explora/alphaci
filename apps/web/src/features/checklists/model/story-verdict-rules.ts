import type { ProjectQaRun, ProjectQaRunItem } from './project-run-types';

export type ItemVerdicts = ReadonlyMap<string, ProjectQaRunItem>;

export const NO_VERDICTS: ItemVerdicts = new Map();

export function verdictsBySourceItem(
  run: ProjectQaRun | null | undefined,
): ItemVerdicts {
  if (!run) return NO_VERDICTS;
  const verdicts = new Map<string, ProjectQaRunItem>();
  for (const runItem of run.items) {
    if (runItem.sourceItemId) verdicts.set(runItem.sourceItemId, runItem);
  }
  return verdicts;
}
