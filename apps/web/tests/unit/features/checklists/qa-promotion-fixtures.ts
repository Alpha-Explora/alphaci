import type { QaPromotionStatusWire } from '../../../../src/shared/api/contracts';

export const HEAD_SHA = '9f8e7d6c5b4a39281706f5e4d3c2b1a098765432';

export function promotionWire(
  overrides: Partial<QaPromotionStatusWire> = {},
): QaPromotionStatusWire {
  return {
    qaBranch: 'uat',
    targetBranch: 'main',
    headSha: HEAD_SHA,
    scope: 'project',
    deliveryProject: { id: 'dp-1', name: 'Storefront' },
    run: null,
    eligible: false,
    reasons: ['QA has not signed the Project off on uat yet.'],
    pullRequest: {
      number: 42,
      url: 'https://github.com/tone/storefront-web/pull/42',
      headSha: HEAD_SHA,
    },
    canMerge: true,
    canOverride: false,
    repositories: [],
    requirementsChanged: false,
    repositoryDelivered: false,
    iterationDelivered: false,
    iteration: null,
    reasonCodes: [],
    ...overrides,
  };
}

export function readyWire(
  overrides: Partial<QaPromotionStatusWire> = {},
): QaPromotionStatusWire {
  return promotionWire({
    run: {
      id: 'prun-1',
      verdict: 'APPROVED',
      signedAt: '2026-10-01T10:00:00Z',
      stale: false,
    },
    eligible: true,
    reasons: [],
    ...overrides,
  });
}

export function apiErrorWith(
  status: number,
  details?: Record<string, unknown>,
) {
  return Object.assign(new Error(`Request failed with status ${status}`), {
    status,
    details,
  });
}
