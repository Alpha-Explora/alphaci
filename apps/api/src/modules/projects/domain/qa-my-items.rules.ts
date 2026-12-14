import type { QaProgress } from '../application/qa-checklists/qa-requirements.contracts';
import type { QaRunItemStatus } from '../application/qa-runs/qa-runs.contracts';

export type QaMyItemsBucket = 'returned' | 'inProgress' | 'todo' | 'readyForQa';

export function bucketMyQaItem(
  progress: QaProgress,
  runItemStatus: QaRunItemStatus | null,
): QaMyItemsBucket | null {
  if (runItemStatus === 'failed' || runItemStatus === 'returned_to_dev') {
    return 'returned';
  }
  if (progress === 'in_progress') {
    return 'inProgress';
  }
  if (progress === 'todo') {
    return 'todo';
  }
  if (runItemStatus === null || runItemStatus === 'pending') {
    return 'readyForQa';
  }
  return null;
}
