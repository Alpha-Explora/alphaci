import type {
  HeadStatusWire,
  MyQaItemsFeedItemWire,
  ProjectMyQaItemsWire,
  ProjectQaRunItemWire,
  ProjectQaCurrentRunWire,
  ProjectQaRunWire,
  RequirementsOverviewWire,
  RunTestCaseWire,
  TeamQaRequirementSummary,
} from '../../../../src/shared/api/contracts';
import type {
  ProjectRequirementsResponseWire,
  RequirementItemWire,
  RequirementWire,
} from '../../../../src/features/checklists/model/requirement-types';

export const DP_ID = 'dp-1';
export const SHA_FE = 'a1b2c3d4e5f60718293a4b5c6d7e8f9012345678';
export const SHA_BE = 'e4f5a6b7c8d90123456789abcdef0123456789ab';
export const SHA_BE_NEW = 'ffffeeee00001111222233334444555566667777';

export function itemWire(
  overrides: Partial<RequirementItemWire> = {},
): RequirementItemWire {
  return {
    id: 'item-1',
    position: 0,
    title: 'As a shopper, I can pay with a saved card',
    acceptanceCriteria:
      'Given a saved card\nWhen I pay\nThen the order is confirmed',
    verificationType: 'manual',
    testIdentifier: null,
    progress: 'todo',
    progressBy: null,
    progressAt: null,
    rowVersion: 1,
    canSetProgress: true,
    testCategories: [],
    ...overrides,
  };
}

export function requirementWire(
  overrides: Partial<RequirementWire> = {},
): RequirementWire {
  return {
    id: 'req-1',
    kind: 'functional',
    deliveryProjectId: DP_ID,
    workspaceId: 'ws-1',
    name: 'Checkout with saved cards',
    description: 'Returning shoppers pay in one tap.',
    version: 1,
    archivedAt: null,
    createdBy: 'user-lead',
    createdAt: '2026-10-01T08:00:00.000Z',
    updatedAt: '2026-10-01T08:00:00.000Z',
    legacyChecklistId: null,
    items: [
      itemWire(),
      itemWire({
        id: 'item-2',
        position: 1,
        title: 'As a shopper, I can save a card',
        progress: 'done',
      }),
    ],
    progressCounts: { todo: 1, in_progress: 0, done: 1 },
    ...overrides,
  };
}

export function systemRequirementWire(
  overrides: Partial<RequirementWire> = {},
): RequirementWire {
  return requirementWire({
    id: 'req-sys',
    kind: 'system',
    name: 'Release smoke test',
    description: null,
    createdAt: '2026-09-01T08:00:00.000Z',
    legacyChecklistId: 'cl-1',
    items: [
      itemWire({
        id: 'sys-1',
        title: 'Checkout works',
        acceptanceCriteria: null,
        verificationType: 'playwright',
        testIdentifier: 'e2e/checkout.spec.ts',
      }),
    ],
    progressCounts: { todo: 1, in_progress: 0, done: 0 },
    ...overrides,
  });
}

export function projectRequirementsWire(
  overrides: Partial<ProjectRequirementsResponseWire> = {},
): ProjectRequirementsResponseWire {
  return {
    deliveryProject: { id: DP_ID, name: 'storefront', groupId: 'ws-1' },
    requirements: [requirementWire(), systemRequirementWire()],
    permissions: {
      canManage: true,
      canSetProgress: true,
      canManageTestCases: true,
    },
    ...overrides,
  };
}

export function headWire(
  overrides: Partial<HeadStatusWire> = {},
): HeadStatusWire {
  return {
    projectId: 'proj-fe',
    repoFullName: 'tone/storefront-web',
    runSha: SHA_FE,
    currentSha: SHA_FE,
    moved: false,
    ...overrides,
  };
}

export function feedItemWire(
  overrides: Partial<MyQaItemsFeedItemWire> = {},
): MyQaItemsFeedItemWire {
  return {
    requirement: {
      id: 'req-1',
      name: 'Checkout with saved cards',
      kind: 'functional',
    },
    item: itemWire(),
    runId: null,
    runItem: null,
    ...overrides,
  };
}

export function myItemsWire(
  overrides: Partial<ProjectMyQaItemsWire> = {},
): ProjectMyQaItemsWire {
  return {
    returned: [],
    inProgress: [],
    todo: [],
    readyForQa: [],
    ...overrides,
  };
}

export function runTestCaseWire(
  overrides: Partial<RunTestCaseWire> = {},
): RunTestCaseWire {
  return {
    id: 'rtc-1',
    sourceTestCaseId: 'tc-1',
    position: 0,
    title: 'Logs in with a saved password',
    expectedResult: 'The profile shows in the header',
    status: 'pending',
    notes: null,
    verifiedBy: null,
    verifiedAt: null,
    rowVersion: 1,
    definitionRowVersion: 1,
    ...overrides,
  };
}

export function runItemWire(
  overrides: Partial<ProjectQaRunItemWire> = {},
): ProjectQaRunItemWire {
  return {
    id: 'run-item-1',
    runId: 'prun-1',
    position: 0,
    description: null,
    targetPersona: 'all',
    canUpdate: true,
    previous: null,
    automated: null,
    sourceItemId: 'item-1',
    attachmentCount: 0,
    testCategories: [],
    poAcceptance: { status: 'pending', acceptedBy: null, acceptedAt: null },
    title: 'As a shopper, I can pay with a saved card',
    acceptanceCriteria: 'Given a saved card',
    requirementId: 'req-1',
    requirementName: 'Checkout with saved cards',
    requirementKind: 'functional',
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
    progress: 'done',
    ...overrides,
  };
}

type RunPermissionsWire = ProjectQaRunWire['permissions'];

const NO_RUN_PERMISSIONS: RunPermissionsWire = {
  canSetVerification: false,
  canSignOff: false,
  canReopen: false,
  canDispatch: false,
  canManageTestCases: false,
  canRecordTestCases: false,
  canAccept: false,
};

export type ProjectRunWireOverrides = Omit<
  Partial<ProjectQaRunWire>,
  'permissions'
> & { permissions?: Partial<RunPermissionsWire> };

export function projectRunWire(
  overrides: ProjectRunWireOverrides = {},
): ProjectQaRunWire {
  const { permissions, ...rest } = overrides;
  return {
    id: 'prun-1',
    scope: 'project',
    deliveryProjectId: DP_ID,
    deliveryProjectName: 'storefront',
    iteration: null,
    branch: 'uat',
    status: 'open',
    createdBy: { id: 'user-qa', login: 'ana-qa' },
    createdAt: '2026-10-01T09:00:00.000Z',
    updatedAt: '2026-10-01T09:00:00.000Z',
    summary: {
      total: 2,
      byStatus: { pending: 2, passed: 0, failed: 0, blocked: 0 },
      openDefects: 0,
      blockers: 0,
    },
    signoff: null,
    repositories: [
      headWire(),
      headWire({
        projectId: 'proj-be',
        repoFullName: 'tone/orders-api',
        runSha: SHA_BE,
        currentSha: SHA_BE,
      }),
    ],
    stale: false,
    requirementsChanged: false,
    items: [
      runItemWire(),
      runItemWire({
        id: 'run-item-2',
        position: 1,
        title: 'Checkout works',
        requirementId: 'req-sys',
        requirementName: 'Release smoke test',
        requirementKind: 'system',
        progress: 'todo',
      }),
    ],
    permissions: {
      canSetVerification: true,
      canSignOff: true,
      canReopen: false,
      canDispatch: true,
      canManageTestCases: true,
      canRecordTestCases: true,
      canAccept: false,
    },
    attachments: { enabled: false, canAdd: false },
    automation: { verify: null, quality: null },
    automationByRepository: [],
    ...rest,
    ...(permissions
      ? { permissions: { ...NO_RUN_PERMISSIONS, ...permissions } }
      : {}),
  };
}

export function currentRunWire(
  overrides: Partial<ProjectQaCurrentRunWire> = {},
): ProjectQaCurrentRunWire {
  return { run: projectRunWire(), heads: [], stale: false, ...overrides };
}

export function overviewRequirementWire(
  overrides: Partial<TeamQaRequirementSummary> = {},
): TeamQaRequirementSummary {
  return {
    id: 'req-1',
    kind: 'functional',
    name: 'Checkout',
    itemCount: 4,
    progressCounts: { todo: 1, in_progress: 2, done: 1 },
    verification: { pending: 1, passed: 2, failed: 0, blocked: 1 },
    latestRunStatus: 'open',
    archivedAt: null,
    ...overrides,
  };
}

export type OverviewGroupWire = RequirementsOverviewWire['groups'][number];

export function overviewGroupWire(
  overrides: Partial<OverviewGroupWire> = {},
): OverviewGroupWire {
  return {
    deliveryProject: { id: 'dp-1', name: 'Storefront' },
    requirements: [overviewRequirementWire()],
    latestRun: {
      id: 'run-1',
      status: 'signed_off',
      createdAt: '2026-10-10T08:00:00Z',
      verdict: 'CONDITIONAL',
      signedOffAt: '2026-10-11T08:00:00Z',
      signedOffBy: 'ana-qa',
    },
    counts: {
      board: { todo: 1, in_progress: 2, in_qa: 3, done: 4 },
      readyForQa: 3,
      openDefects: { blocker: 1, major: 2, minor: 0, unrated: 4 },
      members: { developer: 2, qa: 1 },
    },
    promotion: {
      mergedRepositories: 1,
      totalRepositories: 2,
      lastMergedAt: null,
    },
    iteration: { number: 2, status: 'active', deliveredAt: null },
    viewerMembership: 'developer',
    ...overrides,
  };
}
