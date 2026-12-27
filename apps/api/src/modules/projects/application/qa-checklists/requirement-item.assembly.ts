import type { PlatformAppRole } from '#kernel/ports/platform-admin.port';
import { toDateOnly } from '../../domain/backlog-schedule.rules';
import { canSetProgress } from '../../domain/qa-run-access.rules';
import type {
  QaChecklistItemRow,
  QaChecklistRow,
} from '../../infrastructure/qa-checklists.repository';
import type {
  RequirementItem,
  TestCaseCategory,
} from './qa-requirements.contracts';

export function toRequirementItem(
  item: QaChecklistItemRow,
  role: PlatformAppRole,
  requirement: Pick<QaChecklistRow, 'archived_at'>,
  testCategories: TestCaseCategory[] = [],
): RequirementItem {
  return {
    id: item.id,
    position: item.position,
    title: item.title,
    acceptanceCriteria: item.acceptance_criteria,
    verificationType: item.verification_type,
    testIdentifier: item.test_identifier,
    progress: item.progress,
    progressBy: item.progress_by
      ? { id: item.progress_by, login: item.progress_by_login ?? '' }
      : null,
    progressAt: item.progress_at,
    rowVersion: item.row_version,
    canSetProgress: canSetProgress(role) && !requirement.archived_at,
    testCategories,
    ...(item.due_date !== undefined || item.priority !== undefined
      ? {
          dueDate: toDateOnly(item.due_date),
          priority: item.priority ?? null,
        }
      : {}),
  };
}
