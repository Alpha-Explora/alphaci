import { PROJECT_MY_QA_ITEMS_HASH } from './my-qa-items-summary-rules';
import type { ProjectQaRun, ProjectQaRunItem } from './project-run-types';
import type { Requirement, RequirementItem } from './requirement-types';

export type ChecklistFilter =
  'all' | 'returned' | 'todo' | 'in_progress' | 'done';

export const CHECKLIST_FILTERS: ReadonlyArray<{
  id: ChecklistFilter;
  label: string;
}> = [
  { id: 'all', label: 'All' },
  { id: 'returned', label: 'Returned by QA' },
  { id: 'todo', label: 'To do' },
  { id: 'in_progress', label: 'In progress' },
  { id: 'done', label: 'Done' },
];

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

export function itemFilterKey(
  item: Pick<RequirementItem, 'id' | 'progress'>,
  verdicts: ItemVerdicts,
): Exclude<ChecklistFilter, 'all'> {
  const status = verdicts.get(item.id)?.status;
  if (status === 'failed' || status === 'returned_to_dev') return 'returned';
  return item.progress;
}

export function itemMatches(
  item: Pick<RequirementItem, 'id' | 'progress'>,
  verdicts: ItemVerdicts,
  filter: ChecklistFilter,
): boolean {
  return filter === 'all' || itemFilterKey(item, verdicts) === filter;
}

export function checklistFilterCounts(
  requirements: ReadonlyArray<Pick<Requirement, 'items'>>,
  verdicts: ItemVerdicts,
): Record<ChecklistFilter, number> {
  const counts: Record<ChecklistFilter, number> = {
    all: 0,
    returned: 0,
    todo: 0,
    in_progress: 0,
    done: 0,
  };
  for (const requirement of requirements) {
    for (const item of requirement.items) {
      counts.all += 1;
      counts[itemFilterKey(item, verdicts)] += 1;
    }
  }
  return counts;
}

export function initialChecklistFilter(
  hash: string | null | undefined,
): ChecklistFilter {
  return (hash ?? '').replace(/^#/, '') === PROJECT_MY_QA_ITEMS_HASH
    ? 'returned'
    : 'all';
}

export function emptyFilterText(filter: ChecklistFilter): string {
  switch (filter) {
    case 'returned':
      return 'Nothing returned by QA.';
    case 'todo':
      return 'Nothing left to do.';
    case 'in_progress':
      return 'Nothing in progress.';
    case 'done':
      return 'Nothing marked Done yet.';
    default:
      return 'No items yet.';
  }
}
