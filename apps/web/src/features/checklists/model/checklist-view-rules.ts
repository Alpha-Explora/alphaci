import type { AppRole } from '@/shared/api/contracts';

export type ChecklistView = 'author' | 'developer' | 'qa';

export function checklistViewFor(
  appRole: AppRole | null | undefined,
): ChecklistView {
  if (appRole === 'lead' || appRole === 'admin') return 'author';
  if (appRole === 'qa') return 'qa';
  return 'developer';
}

export const CHECKLIST_VIEW_LABELS: Readonly<Record<ChecklistView, string>> = {
  author: 'Requirements',
  developer: 'Checklist',
  qa: 'QA testing',
};
