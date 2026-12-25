import type { QaProjectRunsRepository } from '../../infrastructure/qa-project-runs.repository';
import type {
  ImportedFeatureResult,
  StoryImportRepository,
} from '../../infrastructure/story-import.repository';
import type { ProjectIterationsService } from './project-iterations.service';
import type { QaAccessService } from './qa-access.service';
import type { QaProjectContextService } from './qa-project-context.service';
import { StoryImportService } from './story-import.service';

const DP = 'dp-1';
const ROW = { feature: 'Checkout', title: 'Pay by card' };

function setup(
  options: {
    canManage?: boolean;
    delivered?: boolean;
    results?: ImportedFeatureResult[];
  } = {},
) {
  const importFeatures = jest.fn().mockResolvedValue(
    options.results ?? [
      {
        requirementId: 'req-1',
        name: 'Checkout',
        created: false,
        added: 1,
        skipped: 2,
      },
      {
        requirementId: 'req-2',
        name: 'Refunds',
        created: true,
        added: 3,
        skipped: 0,
      },
    ],
  );
  const appendMissingItemsToOpenRuns = jest.fn().mockResolvedValue(undefined);
  const audit = { recordBestEffort: jest.fn().mockResolvedValue(undefined) };
  const service = new StoryImportService(
    { importFeatures } as unknown as StoryImportRepository,
    { appendMissingItemsToOpenRuns } as unknown as QaProjectRunsRepository,
    {
      requireProject: jest
        .fn()
        .mockResolvedValue({ deliveryProjectId: DP, groupId: 'group-1' }),
    } as unknown as QaProjectContextService,
    {
      canManage: jest.fn().mockResolvedValue(options.canManage ?? true),
    } as unknown as QaAccessService,
    {
      ensureActiveIteration: jest.fn().mockResolvedValue({ id: 'it-1' }),
      assertWritable: jest.fn(() => {
        if (options.delivered) throw new Error('delivered');
      }),
    } as unknown as ProjectIterationsService,
    audit,
  );
  return { service, importFeatures, appendMissingItemsToOpenRuns, audit };
}

describe('StoryImportService', () => {
  it('adds up what was imported, records each Feature and refreshes open runs', async () => {
    const { service, importFeatures, appendMissingItemsToOpenRuns, audit } =
      setup();

    await expect(
      service.importStories(DP, 'lead-1', { rows: [ROW] }),
    ).resolves.toEqual({ added: 4, skipped: 2, newFeatures: 1 });

    expect(importFeatures).toHaveBeenCalledWith(
      {
        workspaceId: 'group-1',
        deliveryProjectId: DP,
        iterationId: 'it-1',
        createdBy: 'lead-1',
        maxStories: 200,
      },
      [expect.objectContaining({ name: 'Checkout' })],
    );
    expect(
      audit.recordBestEffort.mock.calls.map(
        ([event]: [{ eventCode: string; metadata: { itemCount: number } }]) => [
          event.eventCode,
          event.metadata.itemCount,
        ],
      ),
    ).toEqual([
      ['qa.requirement.updated', 1],
      ['qa.requirement.created', 3],
    ]);
    expect(appendMissingItemsToOpenRuns).toHaveBeenCalledWith('it-1');
  });

  it('records nothing when every story was already there', async () => {
    const { service, appendMissingItemsToOpenRuns, audit } = setup({
      results: [
        {
          requirementId: 'req-1',
          name: 'Checkout',
          created: false,
          added: 0,
          skipped: 1,
        },
      ],
    });
    await expect(
      service.importStories(DP, 'lead-1', { rows: [ROW] }),
    ).resolves.toEqual({ added: 0, skipped: 1, newFeatures: 0 });
    expect(audit.recordBestEffort).not.toHaveBeenCalled();
    expect(appendMissingItemsToOpenRuns).not.toHaveBeenCalled();
  });

  it('still answers when the open QA runs cannot be refreshed', async () => {
    const { service, appendMissingItemsToOpenRuns } = setup();
    appendMissingItemsToOpenRuns.mockRejectedValue(new Error('down'));
    await expect(
      service.importStories(DP, 'lead-1', { rows: [ROW] }),
    ).resolves.toMatchObject({ added: 4 });
  });

  it('refuses other roles, delivered versions and rows it cannot read', async () => {
    const developer = setup({ canManage: false });
    await expect(
      developer.service.importStories(DP, 'dev-1', { rows: [ROW] }),
    ).rejects.toMatchObject({
      response: { code: 'REQUIREMENT_MANAGE_FORBIDDEN' },
    });
    const delivered = setup({ delivered: true });
    await expect(
      delivered.service.importStories(DP, 'lead-1', { rows: [ROW] }),
    ).rejects.toThrow('delivered');

    const { service, importFeatures } = setup();
    await expect(
      service.importStories(DP, 'lead-1', {
        rows: [ROW, { ...ROW, dueDate: '2027-02-31', title: 'Other' }],
      }),
    ).rejects.toMatchObject({
      response: { code: 'STORY_IMPORT_ROW_INVALID', index: 1 },
    });
    await expect(
      service.importStories(DP, 'lead-1', {
        rows: Array.from({ length: 21 }, (_, index) => ({
          feature: `Feature ${String(index)}`,
          title: 'Story',
        })),
      }),
    ).rejects.toMatchObject({
      response: { code: 'STORY_IMPORT_TOO_MANY_FEATURES' },
    });
    expect(importFeatures).not.toHaveBeenCalled();
  });
});
