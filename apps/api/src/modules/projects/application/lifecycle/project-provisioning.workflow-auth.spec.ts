import { ProjectProvisioningApplicationService } from './project-provisioning-application.service';
import type { CatalogService } from '../catalog/catalog.service';
import type { CiService } from '#modules/pipelines/ci/application/ci.service';
import type { GithubService } from '#modules/pipelines/github/infrastructure/github.service';
import { createDefaultWorkflowFragmentRegistry } from '#modules/runtime/index.js';
import type { ProjectsRepository } from '../../infrastructure/projects.repository';

const stagedWorkflowFiles = [
  {
    stage: 'access' as const,
    name: 'ALPHACI 1 Access',
    path: '.github/workflows/00-alphaci-access.yml',
    gated: true,
    yaml: 'name: ALPHACI Access Gate\n',
  },
  {
    stage: 'quality' as const,
    name: 'ALPHACI 2 Quality',
    path: '.github/workflows/10-alphaci-quality.yml',
    gated: true,
    yaml: 'name: ALPHACI Quality\n',
  },
  {
    stage: 'package' as const,
    name: 'ALPHACI 3 Build and Deploy',
    path: '.github/workflows/20-alphaci-package.yml',
    gated: true,
    yaml: 'name: ALPHACI Package\n',
  },
];

const makeCatalogService = () =>
  ({
    getProjectOptions: jest.fn().mockReturnValue({
      recipes: [
        {
          id: 'backend-api-ci',
          templateByProjectType: { 'nestjs-api': 'be-nestjs' },
        },
      ],
    }),
    getStackRuntimeVersion: jest.fn().mockReturnValue(undefined),
    getTemplateById: jest.fn().mockResolvedValue({
      id: 'be-nestjs',
      name: 'NestJS Backend',
      stack: 'nestjs',
      workflowPath: '/template.yml',
    }),
    getResolvedStarterPath: jest.fn().mockReturnValue(null),
  }) as unknown as CatalogService;

const makeGithubService = () =>
  ({
    on: jest.fn(),
    getInstallationAccessTokenForUser: jest.fn().mockResolvedValue(null),
    getInstallationOwnerLogin: jest.fn().mockResolvedValue(undefined),
    getEnforcedOrg: jest.fn().mockReturnValue('owner'),
    getOrganizationProvisioningContextByLogin: jest.fn().mockResolvedValue({
      accessToken: 'installation-token',
      ownerLogin: 'owner',
    }),
    createRepo: jest.fn().mockResolvedValue({
      repoUrl: 'https://github.com/owner/repo',
      ownerLogin: 'owner',
      repoName: 'repo',
    }),
    createBranch: jest.fn().mockResolvedValue(undefined),
    ensurePullRequestProtection: jest
      .fn()
      .mockResolvedValue({ status: 'applied' }),
    setActionsSecret: jest.fn().mockResolvedValue(undefined),
    setActionsSecretStrict: jest.fn().mockResolvedValue(undefined),
    commitFilesToNewBranch: jest
      .fn()
      .mockResolvedValue({ committed: true, commitSha: 'commit-1' }),
    deleteRepo: jest.fn().mockResolvedValue(true),
  }) as unknown as GithubService;

const makeProjectsRepository = () =>
  ({
    create: jest.fn().mockResolvedValue({
      id: 'project-1',
    }),
    updateStatus: jest.fn().mockResolvedValue(undefined),
    deleteByIdAndUser: jest.fn().mockResolvedValue(true),
    listProjectEnvironments: jest.fn().mockResolvedValue([]),
    findAppRole: jest.fn().mockResolvedValue('admin'),
  }) as unknown as ProjectsRepository;

const makeCiService = () =>
  ({
    issueProjectToken: jest.fn().mockResolvedValue({
      token: 'aci_test-token',
      tokenPrefix: 'aci_test-tok',
    }),
  }) as unknown as CiService;

const makeProjectDeploymentProvisioningService = () => ({
  provisionForProject: jest.fn().mockResolvedValue({
    status: 'skipped',
    targets: [],
  }),
  crossLinkServiceUrls: jest.fn().mockResolvedValue(undefined),
});

const stagedWorkflowMetadata = stagedWorkflowFiles.map((file) => ({
  stage: file.stage,
  name: file.name,
  path: file.path,
  gated: file.gated,
}));

describe('ProjectProvisioningApplicationService workflow authorization', () => {
  let support: {
    buildWorkflowBundle: jest.Mock;
    pushStarterFiles: jest.Mock;
    pushWorkflowFile: jest.Mock;
  };
  let service: ProjectProvisioningApplicationService;
  let githubService: GithubService;
  let projectsRepository: ProjectsRepository;
  let ciService: CiService;

  beforeEach(() => {
    githubService = makeGithubService();
    projectsRepository = makeProjectsRepository();
    ciService = makeCiService();

    service = new ProjectProvisioningApplicationService(
      makeCatalogService(),
      githubService,
      projectsRepository,
      ciService,
      makeProjectDeploymentProvisioningService(),
      { get: jest.fn(), getOrThrow: jest.fn() } as never,
      { assertWithinQuota: jest.fn(), assertWithinLimit: jest.fn() } as never,
      {
        getMyWorkspaces: jest
          .fn()
          .mockResolvedValue({ items: [{ id: 'workspace-1' }] }),
      },
      { record: jest.fn() } as never,
      { recordProjectEvent: jest.fn() } as never,
      { ensureLink: jest.fn() } as never,
      createDefaultWorkflowFragmentRegistry(),
      { resolveDefaultCreateTarget: jest.fn() },
      {} as never,
      {
        assertAvailable: jest.fn(),
        ensureAutomaticAssignment: jest.fn().mockResolvedValue(null),
      } as never,
    );

    support = (
      service as unknown as {
        support: typeof support;
      }
    ).support;

    jest.spyOn(support, 'buildWorkflowBundle').mockResolvedValue({
      workflowFiles: stagedWorkflowFiles,
      outputFileName: '00-alphaci-access.yml',
    });
    jest.spyOn(support, 'pushStarterFiles').mockResolvedValue(undefined);
    jest.spyOn(support, 'pushWorkflowFile').mockResolvedValue({
      commitSha: 'commit-1',
      commitUrl: 'https://commit',
    });
  });

  it('pushes every staged workflow file and installs the project CI token as a GitHub Actions secret', async () => {
    const result = await service.createProject(
      'user-1',
      'octocat',
      'gh-token',
      {
        repoName: 'repo',
        visibility: 'private',
        repoShape: 'standalone',
        projectTypeId: 'nestjs-api',
        workflowRecipeId: 'backend-api-ci',
        serviceName: 'api',
      },
    );

    // One commit for every staged file: each extra push started its own
    // pipeline chain on the new repository.
    expect(support.pushWorkflowFile).not.toHaveBeenCalled();
    const commitFiles = (
      githubService as unknown as { commitFilesToNewBranch: jest.Mock }
    ).commitFilesToNewBranch;
    expect(commitFiles).toHaveBeenCalledTimes(1);
    expect(commitFiles).toHaveBeenCalledWith(
      'installation-token',
      'owner/repo',
      {
        fromBranch: 'main',
        newBranch: 'main',
        replaceExisting: true,
        message: 'ci: add ALPHACI workflow',
        files: stagedWorkflowFiles.map((file) => ({
          path: file.path,
          content: file.yaml,
        })),
      },
    );
    const setActionsSecretStrict = (
      githubService as unknown as { setActionsSecretStrict: jest.Mock }
    ).setActionsSecretStrict;
    const issueProjectToken = (
      ciService as unknown as { issueProjectToken: jest.Mock }
    ).issueProjectToken;
    const createProjectRow = (
      projectsRepository as unknown as { create: jest.Mock }
    ).create;

    expect(setActionsSecretStrict).toHaveBeenCalledWith(
      'installation-token',
      'owner',
      'repo',
      'ALPHACI_TOKEN',
      'aci_test-token',
    );
    expect(issueProjectToken).toHaveBeenCalledWith('project-1');
    expect(createProjectRow).toHaveBeenCalledWith(
      expect.objectContaining({
        workflowPath: '.github/workflows/00-alphaci-access.yml',
        /* eslint-disable-next-line @typescript-eslint/no-unsafe-assignment */
        projectOptions: expect.objectContaining({
          workflowFiles: stagedWorkflowMetadata,
        }),
      }),
    );
    expect(result.workflowFiles).toEqual(stagedWorkflowMetadata);
  });
});
