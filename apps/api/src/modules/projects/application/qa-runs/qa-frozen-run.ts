import type {
  ProjectQaRun,
  ProjectQaRunItem,
  QaRunItemStatus,
  QaRunSummaryCounts,
} from './qa-runs.contracts';
import { QA_OPEN_DEFECT_STATUSES } from './qa-runs.contracts';

type Stored = Record<string, unknown>;

const RETIRED_STATUSES: Readonly<Record<string, QaRunItemStatus>> = {
  returned_to_dev: 'failed',
  in_progress: 'pending',
};

const ITEM_DEFAULTS: Omit<
  ProjectQaRunItem,
  'id' | 'runId' | 'position' | 'title' | 'verificationType' | 'status'
> = {
  description: null,
  targetPersona: 'all',
  testIdentifier: null,
  notes: null,
  defectSeverity: null,
  reproductionSteps: null,
  fixRequest: null,
  verifiedBy: null,
  verifiedAt: null,
  rowVersion: 0,
  canUpdate: false,
  previous: null,
  automated: null,
  sourceItemId: null,
  requirementId: null,
  requirementName: null,
  requirementKind: null,
  acceptanceCriteria: null,
  progress: null,
  attachmentCount: 0,
  testCategories: [],
  poAcceptance: { status: 'pending', acceptedBy: null, acceptedAt: null },
};

const RUN_DEFAULTS: Pick<
  ProjectQaRun,
  | 'iteration'
  | 'signoff'
  | 'repositories'
  | 'stale'
  | 'requirementsChanged'
  | 'permissions'
  | 'attachments'
  | 'automation'
  | 'automationByRepository'
> = {
  iteration: null,
  signoff: null,
  repositories: [],
  stale: false,
  requirementsChanged: false,
  permissions: {
    canSetVerification: false,
    canSignOff: false,
    canReopen: false,
    canDispatch: false,
    canManageTestCases: false,
    canRecordTestCases: false,
    canAccept: false,
  },
  attachments: { enabled: false, canAdd: false },
  automation: { verify: null, quality: null },
  automationByRepository: [],
};

function frozenItem(stored: Stored): ProjectQaRunItem {
  const item = { ...ITEM_DEFAULTS, ...stored } as ProjectQaRunItem;
  const status = RETIRED_STATUSES[item.status] ?? item.status;
  return { ...item, status };
}

function summaryOf(items: ProjectQaRunItem[]): QaRunSummaryCounts {
  const byStatus: Record<QaRunItemStatus, number> = {
    pending: 0,
    passed: 0,
    failed: 0,
    blocked: 0,
  };
  let blockers = 0;
  for (const item of items) {
    byStatus[item.status] += 1;
    const open = QA_OPEN_DEFECT_STATUSES.includes(item.status);
    if (open && item.defectSeverity === 'blocker') blockers += 1;
  }
  const openDefects = QA_OPEN_DEFECT_STATUSES.reduce(
    (sum, status) => sum + byStatus[status],
    0,
  );
  return { total: items.length, byStatus, openDefects, blockers };
}

export function frozenRunFrom(stored: Stored): ProjectQaRun {
  const items = Array.isArray(stored.items)
    ? (stored.items as Stored[]).map(frozenItem)
    : [];
  return {
    ...RUN_DEFAULTS,
    ...stored,
    items,
    summary: summaryOf(items),
  } as ProjectQaRun;
}
