import type { QaProgress } from '../application/qa-checklists/qa-requirements.contracts';
import type { QaRunItemStatus } from '../application/qa-runs/qa-runs.contracts';
import { bucketMyQaItem, type QaMyItemsBucket } from './qa-my-items.rules';

describe('bucketMyQaItem', () => {
  const cases: Array<
    [QaProgress, QaRunItemStatus | null, QaMyItemsBucket | null]
  > = [
    ['done', 'failed', 'returned'],
    ['in_progress', 'failed', 'returned'],
    ['todo', 'failed', 'returned'],
    ['done', 'returned_to_dev', 'returned'],
    ['in_progress', 'returned_to_dev', 'returned'],
    ['todo', 'returned_to_dev', 'returned'],
    ['in_progress', null, 'inProgress'],
    ['in_progress', 'pending', 'inProgress'],
    ['in_progress', 'passed', 'inProgress'],
    ['todo', null, 'todo'],
    ['todo', 'pending', 'todo'],
    ['done', null, 'readyForQa'],
    ['done', 'pending', 'readyForQa'],
    ['done', 'passed', null],
    ['done', 'blocked', null],
    ['done', 'in_progress', null],
  ];

  it.each(cases)(
    'progress %s with run item %s is in bucket %s',
    (progress, runItemStatus, bucket) => {
      expect(bucketMyQaItem(progress, runItemStatus)).toBe(bucket);
    },
  );
});
