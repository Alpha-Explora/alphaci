import { MY_ITEMS_BUCKETS } from './project-run-rules';
import type { MyItemsBucket, ProjectMyItems } from './project-run-types';

export type MyQaItemsSummaryCounts = Readonly<Record<MyItemsBucket, number>>;

export const EMPTY_MY_QA_ITEMS_SUMMARY: MyQaItemsSummaryCounts = {
  returned: 0,
  inProgress: 0,
  todo: 0,
  readyForQa: 0,
};

export function projectMyItemsSummary(
  data: ProjectMyItems,
): MyQaItemsSummaryCounts {
  return {
    returned: data.returned.length,
    inProgress: data.inProgress.length,
    todo: data.todo.length,
    readyForQa: data.readyForQa.length,
  };
}

export function myQaItemsSummaryTotal(counts: MyQaItemsSummaryCounts): number {
  return MY_ITEMS_BUCKETS.reduce((sum, bucket) => sum + counts[bucket], 0);
}

const CHIP_LABELS: Readonly<Record<MyItemsBucket, string>> = {
  returned: 'Returned',
  inProgress: 'In progress',
  todo: 'To do',
  readyForQa: 'Ready for QA',
};

export function summaryChipLabel(bucket: MyItemsBucket): string {
  return CHIP_LABELS[bucket];
}
