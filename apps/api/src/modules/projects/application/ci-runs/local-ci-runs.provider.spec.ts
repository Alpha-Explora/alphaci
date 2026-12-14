import { LocalCiRunsProvider } from './local-ci-runs.provider';

describe('LocalCiRunsProvider', () => {
  it('returns an empty run list when fixture mode is disabled', async () => {
    const provider = new LocalCiRunsProvider({ fixtureMode: false });

    await expect(
      provider.listRuns({
        projectId: 'project-1',
        repoFullName: 'tone/orders-api',
        workflowFiles: [],
      }),
    ).resolves.toEqual([]);
  });

  it('returns fixture runs in local mock mode with GitHub links', async () => {
    const provider = new LocalCiRunsProvider({ fixtureMode: true });

    await expect(
      provider.listRuns({
        projectId: 'project-1',
        repoFullName: 'tone/orders-api',
        workflowFiles: [
          {
            name: 'A renamed quality workflow',
            path: '.github/workflows/10-alphaci-quality.yml',
            stage: 'quality',
          },
        ],
      }),
    ).resolves.toEqual([
      expect.objectContaining({
        id: 'local-project-1-quality',
        stage: 'quality',
        workflowName: 'A renamed quality workflow',
        htmlUrl:
          'https://github.com/tone/orders-api/actions/workflows/10-alphaci-quality.yml',
        canRerun: false,
      }),
    ]);
  });
});
