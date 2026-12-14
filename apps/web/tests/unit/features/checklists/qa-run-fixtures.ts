import type { ProjectQaRun } from '../../../../src/features/checklists/model/project-run-types';
import type { QaRunAutomationWire } from '../../../../src/features/checklists/model/qa-automation-types';
import type {
  QaRunItem,
  QaRunItemStatus,
} from '../../../../src/features/checklists/model/qa-run-types';

export interface RunFixture extends Pick<
  ProjectQaRun,
  'id' | 'status' | 'summary' | 'signoff'
> {
  items: QaRunItem[];
  automation?: QaRunAutomationWire | null;
}

const EMPTY_COUNTS: Record<QaRunItemStatus, number> = {
  pending: 0,
  in_progress: 0,
  passed: 0,
  failed: 0,
  blocked: 0,
  returned_to_dev: 0,
};

export function runItem(
  position: number,
  overrides: Partial<QaRunItem> = {},
): QaRunItem {
  return {
    id: `ri-${position}`,
    runId: 'run-1',
    position,
    title: `Check ${position + 1}`,
    description: null,
    targetPersona: 'all',
    verificationType: 'manual',
    testIdentifier: null,
    status: 'pending',
    notes: null,
    defectSeverity: null,
    reproductionSteps: null,
    fixRequest: null,
    verifiedBy: null,
    verifiedAt: null,
    rowVersion: 1,
    canUpdate: true,
    previous: null,
    ...overrides,
  };
}

export function qaRun(overrides: Partial<RunFixture> = {}): RunFixture {
  const items = overrides.items ?? [
    runItem(0, { title: 'Checkout works', targetPersona: 'qa' }),
    runItem(1, { title: 'Totals add up', targetPersona: 'developer' }),
  ];
  const byStatus = { ...EMPTY_COUNTS };
  for (const item of items) byStatus[item.status] += 1;
  return {
    id: 'run-1',
    status: 'open',
    summary: { total: items.length, byStatus, openDefects: 0, blockers: 0 },
    signoff: null,
    ...overrides,
    items,
  };
}
