import { frozenRunFrom } from './qa-frozen-run';

const storedItem = {
  id: 'item-1',
  runId: 'run-1',
  position: 0,
  title: 'Pay with a saved card',
  verificationType: 'manual',
  status: 'passed',
  verifiedBy: { id: 'u-1', login: 'ana-qa' },
  verifiedAt: '2026-06-01T10:00:00Z',
  rowVersion: 3,
};

const storedRun = {
  id: 'run-1',
  scope: 'project',
  deliveryProjectId: 'dp-1',
  deliveryProjectName: 'Storefront',
  branch: 'qa',
  status: 'signed_off',
  createdBy: { id: 'u-1', login: 'ana-qa' },
  createdAt: '2026-06-01T09:00:00Z',
  updatedAt: '2026-06-01T11:00:00Z',
  summary: {
    total: 1,
    byStatus: { pending: 0, passed: 1, failed: 0, blocked: 0 },
    openDefects: 0,
    blockers: 0,
  },
  items: [storedItem],
};

describe('frozenRunFrom', () => {
  it('keeps what the stored run says', () => {
    const run = frozenRunFrom(storedRun);
    expect(run.id).toBe('run-1');
    expect(run.items[0]).toMatchObject({
      title: 'Pay with a saved card',
      status: 'passed',
      verifiedBy: { id: 'u-1', login: 'ana-qa' },
      rowVersion: 3,
    });
    expect(run.summary).toEqual(storedRun.summary);
  });

  it('gives a field a report frozen before it existed the value that means none', () => {
    const run = frozenRunFrom(storedRun);
    expect(run).toMatchObject({
      iteration: null,
      signoff: null,
      repositories: [],
      stale: false,
      requirementsChanged: false,
      attachments: { enabled: false, canAdd: false },
      automation: { verify: null, quality: null },
      automationByRepository: [],
    });
    expect(Object.values(run.permissions)).toEqual(
      Object.values(run.permissions).map(() => false),
    );
    expect(run.items[0]).toMatchObject({
      description: null,
      targetPersona: 'all',
      canUpdate: false,
      previous: null,
      automated: null,
      sourceItemId: null,
      attachmentCount: 0,
      testCategories: [],
      poAcceptance: { status: 'pending', acceptedBy: null, acceptedAt: null },
    });
  });

  it('folds the retired item statuses and counts them again', () => {
    const run = frozenRunFrom({
      ...storedRun,
      items: [
        { ...storedItem, status: 'returned_to_dev', defectSeverity: 'blocker' },
        { ...storedItem, id: 'item-2', status: 'in_progress' },
      ],
    });
    expect(run.items.map((item) => item.status)).toEqual(['failed', 'pending']);
    expect(run.summary).toEqual({
      total: 2,
      byStatus: { pending: 1, passed: 0, failed: 1, blocked: 0 },
      openDefects: 1,
      blockers: 1,
    });
  });
});
