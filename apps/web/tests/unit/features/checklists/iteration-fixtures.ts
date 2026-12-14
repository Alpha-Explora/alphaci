import type {
  ProjectIterationCurrentWire,
  ProjectIterationWire,
} from '../../../../src/shared/api/contracts';

export const DELIVERED_AT = '2026-10-14T10:00:00.000Z';

export function iterationWire(
  overrides: Partial<ProjectIterationWire> = {},
): ProjectIterationWire {
  return { ...currentWire().iteration, ...overrides };
}

export function currentWire(
  overrides: Partial<ProjectIterationCurrentWire> = {},
): ProjectIterationCurrentWire {
  return {
    iteration: {
      id: 'it-3',
      deliveryProjectId: 'dp-1',
      number: 3,
      versionLabel: 'v3.0.0',
      version: { major: 3, minor: 0, patch: 0, label: 'v3.0.0' },
      revisionType: 'major',
      goal: null,
      status: 'active',
      startedAt: '2026-10-01T09:00:00.000Z',
      startedBy: { id: 'u1', login: 'pat' },
      deliveredAt: null,
      deliveredBy: null,
      signoffRunId: null,
    },
    canStartNext: false,
    deliveredRepositories: [],
    coveredRepositories: [
      {
        projectId: 'proj-fe',
        repoFullName: 'tone/storefront-web',
        delivered: true,
        how: 'merged',
      },
      {
        projectId: 'proj-be',
        repoFullName: 'tone/orders-api',
        delivered: false,
        how: null,
      },
    ],
    canMergeAll: true,
    ...overrides,
  };
}

export function deliveredWire(
  overrides: Partial<ProjectIterationCurrentWire> = {},
): ProjectIterationCurrentWire {
  return currentWire({
    iteration: {
      ...currentWire().iteration,
      status: 'delivered',
      deliveredAt: DELIVERED_AT,
      deliveredBy: { id: 'u2', login: 'ana' },
      signoffRunId: 'prun-1',
    },
    deliveredRepositories: [
      {
        projectId: 'proj-fe',
        repoFullName: 'tone/storefront-web',
        uatHeadSha: 'aaa',
        mergeSha: 'abc1234ffff',
        prNumber: 12,
        how: 'merged',
        at: DELIVERED_AT,
      },
      {
        projectId: 'proj-be',
        repoFullName: 'tone/orders-api',
        uatHeadSha: 'bbb',
        mergeSha: null,
        prNumber: null,
        how: 'already_in_main',
        at: DELIVERED_AT,
      },
    ],
    coveredRepositories: [
      {
        projectId: 'proj-fe',
        repoFullName: 'tone/storefront-web',
        delivered: true,
        how: 'merged',
      },
      {
        projectId: 'proj-be',
        repoFullName: 'tone/orders-api',
        delivered: true,
        how: 'already_in_main',
      },
    ],
    canMergeAll: false,
    ...overrides,
  });
}

export function startableWire(
  overrides: Partial<ProjectIterationCurrentWire> = {},
): ProjectIterationCurrentWire {
  return deliveredWire({ canStartNext: true, ...overrides });
}

export function waitingWire(
  overrides: Partial<ProjectIterationCurrentWire> = {},
): ProjectIterationCurrentWire {
  return deliveredWire({ canStartNext: false, ...overrides });
}
