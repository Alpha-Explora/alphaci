import type { DatabaseService } from '#kernel/db/database.service';
import type { QaRunsRepository } from '../../infrastructure/qa-runs.repository';
import type {
  QaProjectContext,
  QaProjectContextService,
} from '../qa-checklists/qa-project-context.service';
import { RepositoryRunsFilingService } from './repository-runs-filing.service';

const folder = (deliveryProjectId: string): QaProjectContext => ({
  deliveryProjectId,
  groupId: 'team-1',
  name: 'Checkout',
  repositories: [],
});

function setup(options: {
  enabled?: boolean;
  unfiled: string[];
  folders: Record<string, QaProjectContext | null>;
}) {
  const runs = {
    listUnfiledRepositoryRunProjects: jest
      .fn()
      .mockResolvedValue(options.unfiled),
    fileRepositoryRuns: jest.fn().mockResolvedValue(2),
  };
  const projectContext = {
    findProjectOfRepository: jest.fn((projectId: string) =>
      Promise.resolve(options.folders[projectId] ?? null),
    ),
  };
  const database = { isEnabled: () => options.enabled ?? true };
  const service = new RepositoryRunsFilingService(
    database as unknown as DatabaseService,
    runs as unknown as QaRunsRepository,
    projectContext as unknown as QaProjectContextService,
  );
  return { service, runs, projectContext };
}

describe('RepositoryRunsFilingService', () => {
  it("files each repository's runs under the Project it belongs to", async () => {
    const { service, runs } = setup({
      unfiled: ['repo-web', 'repo-api'],
      folders: { 'repo-web': folder('dp-1'), 'repo-api': folder('dp-2') },
    });

    await expect(service.file()).resolves.toEqual({
      filedRuns: 4,
      unfiledRepositories: [],
    });
    expect(runs.fileRepositoryRuns).toHaveBeenCalledWith('repo-web', 'dp-1');
    expect(runs.fileRepositoryRuns).toHaveBeenCalledWith('repo-api', 'dp-2');
  });

  it('leaves the runs of a repository outside every Project where they are', async () => {
    const { service, runs } = setup({
      unfiled: ['repo-web', 'repo-loose'],
      folders: { 'repo-web': folder('dp-1') },
    });

    await expect(service.file()).resolves.toEqual({
      filedRuns: 2,
      unfiledRepositories: ['repo-loose'],
    });
    expect(runs.fileRepositoryRuns).toHaveBeenCalledTimes(1);
  });

  it('does nothing at startup without a database', () => {
    const { service, runs } = setup({
      enabled: false,
      unfiled: [],
      folders: {},
    });

    service.onApplicationBootstrap();

    expect(runs.listUnfiledRepositoryRunProjects).not.toHaveBeenCalled();
  });

  it('logs instead of failing startup when filing throws', async () => {
    const { service, runs } = setup({ unfiled: [], folders: {} });
    runs.listUnfiledRepositoryRunProjects.mockRejectedValue(new Error('down'));
    const warn = jest
      .spyOn(
        (service as unknown as { logger: { warn: () => void } }).logger,
        'warn',
      )
      .mockImplementation(() => undefined);

    service.onApplicationBootstrap();
    await new Promise((resolve) => setImmediate(resolve));

    expect(warn).toHaveBeenCalledWith(expect.stringContaining('down'));
  });
});
