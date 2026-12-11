import { readFile } from 'node:fs/promises';

import {
  ConflictException,
  BadRequestException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';

import type { CatalogService } from '../catalog/catalog.service.js';
import type { CiService } from '#modules/pipelines/ci/application/ci.service.js';
import { GithubRepoDeleteError } from '#modules/pipelines/github/infrastructure/github.service.js';
import type { GithubService } from '#modules/pipelines/github/infrastructure/github.service.js';
import type { WorkspacesService } from '#modules/identity-access/workspaces/application/workspaces.service.js';
import type { ProjectsRepository } from '../../infrastructure/projects.repository.js';
import type { ConfigService } from '@nestjs/config';
import type { AuditQueryPort } from '#kernel/ports/audit.port';
import type { DeploymentTargetsQuery } from '#kernel/ports/deployment-runtime.port';
import type {
  AuditEventPublisher,
  NotificationEventPublisher,
} from '#kernel/events/platform-event-publisher.js';
import type { GithubProjectPort } from '#kernel/ports/github.port';
import type { OnpremAssignmentPort } from '#kernel/ports/onprem-assignment.port';
import type { ProjectLinkPort } from '#kernel/ports/project-link.port';
import type { SonarCloudSetupService } from './sonar-cloud-setup.service.js';
import { ProjectDashboardService } from '../dashboard/project-dashboard.service.js';
import { ProjectWorkflowsService } from '../workflows/project-workflows.service.js';
import { ProjectLifecycleService } from './project-lifecycle.service.js';
import { ProjectProvisioningApplicationService } from './project-provisioning-application.service.js';
import { ProjectReconciliationService } from './project-reconciliation.service.js';
import { WorkflowFragmentRegistry } from '#kernel/ports/workflow-fragment.port';
import { renderWorkflowFragment } from '#modules/runtime/infrastructure/providers/render/render-workflow.fragment';
import { vercelWorkflowFragment } from '#modules/runtime/infrastructure/providers/vercel/vercel-workflow.fragment';

jest.mock('node:fs/promises', () => ({
  readFile: jest.fn(),
}));

const mockedReadFile = readFile as jest.MockedFunction<typeof readFile>;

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
      name: 'Backend API',
      workflowPath: 'workflow-templates/be-nestjs.yml',
    }),
  }) as unknown as CatalogService;

const makeGithubService = () =>
  ({
    on: jest.fn(),
    getInstallationAccessTokenForUser: jest.fn().mockResolvedValue('app-token'),
    getInstallationAccessTokenForUserRepo: jest
      .fn()
      .mockResolvedValue('app-token'),
    getInstallationOwnerLogin: jest.fn().mockResolvedValue(undefined),
    getEnforcedOrg: jest.fn().mockReturnValue(''),
    getOrganizationProvisioningContext: jest.fn().mockResolvedValue({
      accessToken: 'installation-token',
      ownerLogin: 'tone',
    }),
    getOrganizationProvisioningContextByLogin: jest.fn().mockResolvedValue({
      accessToken: 'installation-token',
      ownerLogin: 'Alpha-Explora',
    }),
    createRepo: jest.fn().mockResolvedValue({
      repoUrl: 'https://github.com/tone/orders-api',
      cloneUrl: 'https://github.com/tone/orders-api.git',
      ownerLogin: 'tone',
      repoName: 'orders-api',
    }),
    createBranch: jest.fn().mockResolvedValue(undefined),
    putFileContent: jest.fn().mockResolvedValue({
      commitSha: 'commit-sha',
      commitUrl: 'https://github.com/tone/orders-api/commit/commit-sha',
    }),
    createPullRequest: jest.fn().mockResolvedValue({
      number: 42,
      htmlUrl: 'https://github.com/tone/orders-api/pull/42',
    }),
    getRepo: jest.fn().mockResolvedValue({
      fullName: 'tone/orders-api',
      htmlUrl: 'https://github.com/tone/orders-api',
      defaultBranch: 'main',
      private: false,
    }),
    ensurePullRequestProtection: jest
      .fn()
      .mockResolvedValue({ status: 'applied' }),
    setActionsSecret: jest.fn().mockResolvedValue(undefined),
    setActionsSecretStrict: jest.fn().mockResolvedValue(undefined),
    deleteRepo: jest.fn().mockResolvedValue(true),
    deleteRepoForUser: jest.fn().mockResolvedValue(undefined),
    // Onboarding an existing repository (2026-08-18). Defaults describe a
    // clean repo: no secrets set, no uat branch yet.
    listActionsSecretNames: jest.fn().mockResolvedValue(new Set<string>()),
    deleteActionsSecret: jest.fn().mockResolvedValue(undefined),
    branchExists: jest.fn().mockResolvedValue(false),
    requiresPullRequestToPush: jest.fn().mockResolvedValue(false),
    // Pipeline owners. The default owner `tone` is a personal account, which
    // has no teams: no CODEOWNERS file and no ruleset.
    isOrganizationAccount: jest.fn().mockResolvedValue(false),
    ensurePipelineOwnersTeam: jest.fn().mockResolvedValue({
      status: 'unavailable',
      error: 'tone is a personal account, which has no teams',
    }),
    ensurePipelineOwnersRuleset: jest
      .fn()
      .mockResolvedValue({ status: 'applied' }),
    fastForwardBranch: jest.fn().mockResolvedValue(true),
  }) as unknown as GithubService;

const makeProjectsRepository = () =>
  ({
    create: jest.fn().mockResolvedValue({
      id: 'project-1',
    }),
    updateStatus: jest.fn().mockResolvedValue(undefined),
    deleteByIdAndUser: jest.fn().mockResolvedValue(true),
    findByIdAndUser: jest.fn().mockResolvedValue({
      id: 'project-1',
      repo_full_name: 'tone/orders-api',
    }),
    // app_role is the disconnect/lifecycle authority (see
    // persona-access.rules.ts); default to a persona allowed to disconnect
    // so tests unrelated to the role gate do not each need to set it.
    findAppRole: jest.fn().mockResolvedValue('admin'),
    listByUser: jest.fn().mockResolvedValue([]),
    listProjectEnvironments: jest.fn().mockResolvedValue([]),
  }) as unknown as ProjectsRepository;

const makeCiService = () =>
  ({
    issueProjectToken: jest.fn().mockResolvedValue({
      token: 'flowci-token',
    }),
  }) as unknown as CiService;

const makeWorkspacesService = () =>
  ({
    getMyWorkspaces: jest.fn().mockResolvedValue({
      enabled: true,
      items: [
        {
          id: 'workspace-1',
          name: 'Personal workspace',
          kind: 'personal',
          role: 'admin',
        },
      ],
    }),
  }) as unknown as WorkspacesService;

const makeOverviewReadRepositories = () => ({
  ciTokensRepository: {
    findProjectTokenStatus: jest.fn().mockResolvedValue({
      status: 'active',
      tokenPrefix: 'aci_test',
      createdAt: '2026-06-12T00:00:00.000Z',
      updatedAt: '2026-06-12T00:00:00.000Z',
      revokedAt: null,
    }),
  },
  deploymentTargetsRepository: {
    listDeploymentTargets: jest.fn().mockResolvedValue([
      {
        id: 'target-1',
        projectId: 'project-1',
        slot: 'backend',
        ownershipMode: 'flowci_managed',
        provider: 'render',
        providerConnectionId: null,
        providerProjectId: 'srv-123',
        providerProjectName: 'orders-api-test',
        repoFullName: 'tone/orders-api',
        branchName: 'test',
        rootDirectory: '.',
        buildCommand: 'npm run build',
        startCommand: 'npm run start:prod',
        environmentMap: {},
        deploymentStrategy: 'render_image_pushed',
        providerMetadata: {},
        status: 'active',
      },
    ]),
  },
  envVarsRepository: {
    listEnvMetadata: jest.fn().mockResolvedValue([
      {
        id: 'env-1',
        projectId: 'project-1',
        deploymentTargetId: 'target-1',
        environment: 'test',
        key: 'DATABASE_URL',
        provider: 'render',
        valueStored: false,
        lastProvisionedAt: '2026-06-12T00:00:00.000Z',
        lastProvisionedBy: 'user-1',
        status: 'provisioned',
        errorSummary: null,
      },
    ]),
  },
  workflowHistoryRepository: {
    listByUser: jest.fn().mockResolvedValue([
      {
        id: 'history-1',
        createdAt: '2026-06-12T00:00:00.000Z',
        templateId: 'be-nestjs',
        templateName: 'Backend API',
        stack: 'nestjs',
        serviceName: 'orders-api',
        outputFileName: '00-alphaci-access.yml',
        sourceWorkflowFile: 'workflow-templates/be-nestjs.yml',
        sourcePropertiesFile: 'workflow-templates/be-nestjs.properties',
        lineCount: 42,
        yaml: 'name: ALPHACI 1 Access',
      },
      {
        id: 'history-other',
        createdAt: '2026-06-11T00:00:00.000Z',
        templateId: 'other',
        templateName: 'Other',
        stack: 'nodejs',
        serviceName: 'other',
        outputFileName: 'other.yml',
        sourceWorkflowFile: 'workflow-templates/other.yml',
        sourcePropertiesFile: 'workflow-templates/other.properties',
        lineCount: 10,
        yaml: 'name: Other',
      },
    ]),
    listForProjectIdentity: jest.fn().mockResolvedValue([
      {
        id: 'history-1',
        createdAt: '2026-06-12T00:00:00.000Z',
        templateId: 'be-nestjs',
        templateName: 'Backend API',
        stack: 'nestjs',
        serviceName: 'orders-api',
        outputFileName: '00-alphaci-access.yml',
        sourceWorkflowFile: 'workflow-templates/be-nestjs.yml',
        sourcePropertiesFile: 'workflow-templates/be-nestjs.properties',
        lineCount: 42,
        yaml: 'name: ALPHACI 1 Access',
      },
    ]),
  },
  dashboardSnapshotsRepository: {
    findLatestByProject: jest.fn().mockResolvedValue(null),
    createSnapshot: jest.fn().mockResolvedValue({
      id: 'snapshot-1',
      projectId: 'project-1',
      status: 'ok',
      summary: {
        mode: 'local_snapshot',
        projectId: 'project-1',
      },
      findings: [],
      startedAt: '2026-06-12T00:00:00.000Z',
      completedAt: '2026-06-12T00:00:01.000Z',
      createdBy: 'user-1',
      createdAt: '2026-06-12T00:00:01.000Z',
    }),
  },
  workflowSettingsRepository: {
    findByProject: jest.fn().mockResolvedValue(null),
  },
  workflowUpdateRequestsRepository: {
    createRequest: jest.fn().mockResolvedValue({
      id: 'request-1',
      projectId: 'project-1',
      branchName: 'alphaci/workflow-update-20260612000000',
      pullRequestNumber: 42,
      pullRequestUrl: 'https://github.com/tone/orders-api/pull/42',
      status: 'created',
    }),
  },
});

const makeProjectFeatureConfig = (options?: {
  syncSnapshots?: boolean;
  workflowSettingsPreview?: boolean;
  workflowUpdatePr?: boolean;
}) =>
  ({
    getOrThrow: jest.fn().mockReturnValue({
      projectSyncSnapshots: {
        enabled: options?.syncSnapshots ?? true,
      },
      workflowSettingsPreview: {
        enabled: options?.workflowSettingsPreview ?? false,
      },
      workflowUpdatePr: {
        enabled: options?.workflowUpdatePr ?? false,
      },
    }),
  }) as never;

const workflowFragmentRegistry = new WorkflowFragmentRegistry([
  renderWorkflowFragment,
  vercelWorkflowFragment,
]);

const deploymentProvisioningDefaults = {
  resolveDefaultCreateTarget: ({
    serviceName,
    repoName,
    servicePath,
  }: {
    serviceName: string;
    repoName: string;
    servicePath?: string;
  }) => {
    const base = (serviceName || repoName || 'backend')
      .trim()
      .toLowerCase()
      .replaceAll(/[^a-z0-9._-]+/g, '-')
      .replaceAll(/^-+|-+$/g, '');
    const rootDirectory = servicePath?.trim() || '.';
    return {
      slot: 'backend' as const,
      provider: 'render',
      ownershipMode: 'flowci_managed' as const,
      projectName: `${base || 'backend'}-uat`,
      branchName: 'uat',
      rootDirectory,
      buildCommand: 'npm ci && npm run build',
      startCommand: 'npm run start:prod',
      renderDeployMethod: 'managed_image' as const,
      renderServiceType: 'web_service' as const,
      renderRuntime: 'docker' as const,
      renderInstanceType: 'free',
      renderRegion: 'singapore',
      dockerContext: rootDirectory,
      dockerfilePath: 'Dockerfile',
      env: [],
    };
  },
};

/**
 * A port the code under test calls but these specs do not assert on: every
 * method resolves to undefined, the way an absent publisher or quota check
 * behaves.
 */
const quietPort = <T>(): T =>
  new Proxy(
    {},
    {
      get: (target: Record<string | symbol, unknown>, key) =>
        (target[key] ??= jest.fn().mockResolvedValue(undefined)),
    },
  ) as T;

const capabilityResolverFor = (configService: unknown) => ({
  deployment: jest.fn(() => {
    const config = (
      configService as {
        getOrThrow?: (key: string) => Record<string, Record<string, unknown>>;
      }
    )?.getOrThrow?.('app');
    const enabled = (path: string) => {
      const segments = path.split('.');
      const section = segments[0];
      const key = segments[1];
      return (
        section !== undefined &&
        key !== undefined &&
        config?.[section]?.[key] === true
      );
    };
    const capabilityFlags: readonly [string, string][] = [
      ['projects.sync-snapshots', 'projectSyncSnapshots.enabled'],
      ['projects.workflow-settings-preview', 'workflowSettingsPreview.enabled'],
      ['projects.workflow-update-pr', 'workflowUpdatePr.enabled'],
      ['pipelines.ci-run-tracking', 'ciRunTracking.enabled'],
      ['runtime.deployment-history', 'deploymentHistory.enabled'],
      ['runtime.drift-detection', 'driftDetection.enabled'],
    ];
    return new Set(
      capabilityFlags.filter(([, path]) => enabled(path)).map(([key]) => key),
    );
  }),
});

/**
 * Composes the focused Projects services the way ProjectsModule does, from the
 * positional collaborators these specs were written against:
 *
 *   0 catalog, 1 github, 2 projects repository, 3 ci, 4 deployment
 *   provisioning, 5 ci tokens, 6 deployment targets, 7 env metadata,
 *   8 workflow history, 9 dashboard snapshots, 10 config, 11 workflow
 *   settings, 12 workflow update requests, 13 usage quota, 14 audit sink,
 *   15 workspaces, 16 notifications, 17 (unused), 18 project link,
 *   19 (unused), 20 audit publisher, 21-23 (unused), 24 audit query.
 *
 * `pushWorkflowFile` records one call per workflow file committed through the
 * GitHub port, so a spec can spy on it to read the generated YAML.
 */
const makeProjectsService = (...args: unknown[]) => {
  const at = <T>(index: number, fallback: () => unknown): T =>
    (args[index] ?? fallback()) as T;
  const catalog = at<CatalogService>(0, () => makeCatalogService());
  const github = at<Record<string, unknown>>(1, () => makeGithubService());
  const projectsRepository = at<ProjectsRepository>(2, () =>
    makeProjectsRepository(),
  );
  const config = at<ConfigService>(10, () => makeProjectFeatureConfig());
  const audit = at<AuditEventPublisher>(20, () =>
    at<AuditEventPublisher>(14, () => quietPort()),
  );
  const notifications = at<NotificationEventPublisher>(16, () => quietPort());
  const projectLink = at<ProjectLinkPort>(18, () => quietPort());
  const capabilityResolver = capabilityResolverFor(config) as never;
  const deploymentTargets = at<DeploymentTargetsQuery>(6, () => ({
    listDeploymentTargets: jest.fn().mockResolvedValue([]),
  }));

  // Every repository write the provisioning slice makes (scaffold files one
  // by one, workflow files in one commit) is reported through
  // `subject.pushWorkflowFile`, so a spec can spy on it to read the content.
  // Unspied, a single-file write still reaches the GitHub mock.
  let committing = false;
  const commitResult = (owner: string, repo: string) => ({
    commitSha: 'commit-sha',
    commitUrl: `https://github.com/${owner}/${repo}/commit/commit-sha`,
  });
  const subject = {
    pushWorkflowFile: async (
      accessToken: string,
      owner: string,
      repo: string,
      filePath: string,
      content: string,
      commitMessage = 'ci: add ALPHACI workflow',
      branch = 'main',
    ): Promise<{ commitSha: string; commitUrl: string | null }> => {
      const putFileContent = github['putFileContent'] as
        | jest.Mock<Promise<{ commitSha: string; commitUrl: string | null }>>
        | undefined;
      if (committing || !putFileContent) return commitResult(owner, repo);
      return putFileContent(
        accessToken,
        owner,
        repo,
        filePath,
        content,
        branch,
        commitMessage,
      );
    },
  };
  const writes = {
    putFileContent: (
      accessToken: string,
      owner: string,
      repo: string,
      filePath: string,
      content: string,
      branch: string,
      message: string,
    ) =>
      subject.pushWorkflowFile(
        accessToken,
        owner,
        repo,
        filePath,
        content,
        message,
        branch,
      ),
    commitFilesToNewBranch: async (
      accessToken: string,
      repoFullName: string,
      input: {
        newBranch: string;
        message: string;
        files: Array<{ path: string; content: string }>;
      },
    ) => {
      const [owner = '', repo = ''] = repoFullName.split('/');
      let commitSha = 'commit-sha';
      committing = true;
      try {
        for (const file of input.files) {
          ({ commitSha } = await subject.pushWorkflowFile(
            accessToken,
            owner,
            repo,
            file.path,
            file.content,
            input.message,
            input.newBranch,
          ));
        }
      } finally {
        committing = false;
      }
      const commitFiles = github['commitFilesToNewBranch'] as
        | jest.Mock<
            Promise<{ committed: boolean; commitSha: string } | undefined>
          >
        | undefined;
      return (
        (await commitFiles?.(accessToken, repoFullName, input)) ?? {
          committed: true,
          commitSha,
        }
      );
    },
  };
  // Read through to the mock on every call: specs replace its methods after
  // the service is built.
  const githubPort = new Proxy(github, {
    get: (target, key) =>
      key in writes
        ? writes[key as keyof typeof writes]
        : target[key as string],
  }) as unknown as GithubProjectPort;

  const provisioning = new ProjectProvisioningApplicationService(
    catalog,
    githubPort,
    projectsRepository,
    at(3, () => makeCiService()),
    at(4, () => quietPort()),
    config,
    at(13, () => quietPort()),
    at(15, () => makeWorkspacesService()),
    notifications,
    audit,
    projectLink,
    workflowFragmentRegistry,
    deploymentProvisioningDefaults as never,
    {
      isFeatureRuleEnabled: () => false,
      countActiveFeatures: async (ids: readonly string[]) =>
        new Map(ids.map((id) => [id, 0])),
    },
    {
      assertAvailable: jest.fn(),
      assignProvisionedEnvironment: jest.fn(),
      ensureAutomaticAssignment: jest.fn().mockResolvedValue(null),
    } as unknown as OnpremAssignmentPort,
  );
  const dashboard = new ProjectDashboardService(
    projectsRepository,
    at(5, () => ({
      findProjectTokenStatus: jest.fn().mockResolvedValue(null),
    })),
    deploymentTargets,
    at(7, () => ({ listEnvMetadata: jest.fn().mockResolvedValue([]) })),
    at(8, () => ({ listForProjectIdentity: jest.fn().mockResolvedValue([]) })),
    at(9, () => ({ findLatestByProject: jest.fn().mockResolvedValue(null) })),
    projectLink,
    at<AuditQueryPort>(24, () => ({
      listProjectEvents: jest
        .fn()
        .mockResolvedValue({ enabled: true, items: [], next: null }),
    })),
    audit,
    notifications,
    capabilityResolver,
    quietPort(),
  );
  const workflows = new ProjectWorkflowsService(
    projectsRepository,
    githubPort,
    catalog,
    at(11, () => quietPort()),
    at(12, () => quietPort()),
    at(13, () => quietPort()),
    audit,
    notifications,
    workflowFragmentRegistry,
    capabilityResolver,
    deploymentTargets,
    config,
  );
  const lifecycle = new ProjectLifecycleService(
    provisioning,
    projectsRepository,
    githubPort,
    notifications,
    audit,
    quietPort(),
    {
      disableAutomaticAnalysis: jest
        .fn()
        .mockResolvedValue({ projectKey: '', disabled: false, message: '' }),
      deleteProject: jest.fn().mockResolvedValue({
        status: 'skipped',
        sonarProjectKey: '',
        message: '',
      }),
    } as unknown as SonarCloudSetupService,
  );
  const reconciliation = new ProjectReconciliationService(
    projectsRepository,
    githubPort,
    notifications,
    audit,
  );

  return Object.assign(subject, {
    createProject: provisioning.createProject.bind(provisioning),
    setupProject: provisioning.setupProject.bind(provisioning),
    buildWorkflowYaml: provisioning.buildWorkflowYaml.bind(provisioning),
    listProjects: dashboard.listProjects.bind(dashboard),
    getProjectOverview: dashboard.getProjectOverview.bind(dashboard),
    getProjectReference: dashboard.getProjectReference.bind(dashboard),
    syncProjectSnapshot: dashboard.syncProjectSnapshot.bind(dashboard),
    listProjectAuditEvents: dashboard.listProjectAuditEvents.bind(dashboard),
    getWorkflowSettings: workflows.getWorkflowSettings.bind(workflows),
    previewWorkflowSettings: workflows.previewWorkflowSettings.bind(workflows),
    createWorkflowUpdatePullRequest:
      workflows.createWorkflowUpdatePullRequest.bind(workflows),
    disconnectProject: lifecycle.disconnectProject.bind(lifecycle),
    syncProjects: lifecycle.syncProjects.bind(lifecycle),
    reconcileDeletedRepos:
      reconciliation.reconcileDeletedRepos.bind(reconciliation),
  });
};

type ProjectsService = ReturnType<typeof makeProjectsService>;

describe('Projects application services', () => {
  let service: ProjectsService;
  let githubService: GithubService;
  let githubServiceMock: {
    getInstallationAccessTokenForUser: jest.Mock;
    getInstallationAccessTokenForUserRepo: jest.Mock;
    getEnforcedOrg: jest.Mock;
    getOrganizationProvisioningContext: jest.Mock;
    getOrganizationProvisioningContextByLogin: jest.Mock;
    createRepo: jest.Mock;
    createBranch: jest.Mock;
    ensurePullRequestProtection: jest.Mock;
    setActionsSecretStrict: jest.Mock;
    setActionsSecret: jest.Mock;
    getRepo: jest.Mock;
    branchExists: jest.Mock;
    listActionsSecretNames: jest.Mock;
    deleteActionsSecret: jest.Mock;
  };
  let projectDeploymentProvisioningService: {
    provisionForProject: jest.Mock;
  };
  let pushWorkflowFileSpy: jest.SpyInstance;

  beforeEach(() => {
    mockedReadFile.mockResolvedValue(`
name: CI
on:
  workflow_dispatch:
    inputs: {}
jobs:
  pipeline:
    with: {}
`);

    githubService = makeGithubService();
    githubServiceMock = githubService as unknown as {
      getInstallationAccessTokenForUser: jest.Mock;
      getInstallationAccessTokenForUserRepo: jest.Mock;
      getEnforcedOrg: jest.Mock;
      getOrganizationProvisioningContext: jest.Mock;
      getOrganizationProvisioningContextByLogin: jest.Mock;
      createRepo: jest.Mock;
      createBranch: jest.Mock;
      ensurePullRequestProtection: jest.Mock;
      setActionsSecretStrict: jest.Mock;
      setActionsSecret: jest.Mock;
      getRepo: jest.Mock;
      branchExists: jest.Mock;
      listActionsSecretNames: jest.Mock;
      deleteActionsSecret: jest.Mock;
    };
    projectDeploymentProvisioningService = {
      provisionForProject: jest.fn().mockResolvedValue({
        status: 'skipped',
        targets: [],
      }),
    };
    service = makeProjectsService(
      makeCatalogService(),
      githubService,
      makeProjectsRepository(),
      makeCiService(),
      projectDeploymentProvisioningService,
    );

    pushWorkflowFileSpy = jest
      .spyOn(
        service as unknown as {
          pushWorkflowFile: (
            accessToken: string,
            owner: string,
            repo: string,
            filePath: string,
            content: string,
          ) => Promise<{ commitSha: string; commitUrl: string | null }>;
        },
        'pushWorkflowFile',
      )
      .mockResolvedValue({
        commitSha: 'commit-sha',
        commitUrl: 'https://github.com/tone/orders-api/commit/commit-sha',
      });
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('uses the selected installation to create and configure an organization repository', async () => {
    await service.createProject('user-1', 'tone', 'oauth-token', {
      repoName: 'orders-api',
      visibility: 'private',
      projectTypeId: 'nestjs-api',
      workflowRecipeId: 'backend-api-ci',
      serviceName: 'orders-api',
      ownerType: 'organization',
      installationId: 12345,
    });

    expect(
      githubServiceMock.getOrganizationProvisioningContext,
    ).toHaveBeenCalledWith('user-1', 12345);
    expect(githubServiceMock.createRepo).toHaveBeenCalledWith(
      'installation-token',
      expect.objectContaining({ repoName: 'orders-api' }),
      'tone',
    );
    expect(githubServiceMock.setActionsSecretStrict).toHaveBeenCalledWith(
      'installation-token',
      'tone',
      'orders-api',
      'ALPHACI_TOKEN',
      'flowci-token',
    );
  });

  it('creates an organization repository without any user OAuth token', async () => {
    await service.createProject('user-1', 'tone', null, {
      repoName: 'orders-api',
      visibility: 'private',
      projectTypeId: 'nestjs-api',
      workflowRecipeId: 'backend-api-ci',
      serviceName: 'orders-api',
      ownerType: 'organization',
      installationId: 12345,
    });

    expect(
      githubServiceMock.getOrganizationProvisioningContext,
    ).toHaveBeenCalledWith('user-1', 12345);
    expect(githubServiceMock.createRepo).toHaveBeenCalledWith(
      'installation-token',
      expect.objectContaining({ repoName: 'orders-api' }),
      'tone',
    );
  });

  /* installationId is still required: without it there is no installation to
   * create through, and silently falling back to some other one would write to
   * an org the caller did not name. */
  it('still rejects an organization request with no installationId', async () => {
    await expect(
      service.createProject('user-1', 'tone', null, {
        repoName: 'orders-api',
        visibility: 'private',
        projectTypeId: 'nestjs-api',
        workflowRecipeId: 'backend-api-ci',
        serviceName: 'orders-api',
        ownerType: 'organization',
      }),
    ).rejects.toThrow('installationId is required');
    expect(githubServiceMock.createRepo).not.toHaveBeenCalled();
  });

  it('forces every repository into the enforced org regardless of ownerType', async () => {
    githubServiceMock.getEnforcedOrg.mockReturnValue('Alpha-Explora');

    await service.createProject('user-1', 'tone', 'oauth-token', {
      repoName: 'orders-api',
      visibility: 'private',
      projectTypeId: 'nestjs-api',
      workflowRecipeId: 'backend-api-ci',
      serviceName: 'orders-api',
      // Even a "personal" request must land in the enforced org.
      ownerType: 'personal',
    });

    expect(
      githubServiceMock.getOrganizationProvisioningContextByLogin,
    ).toHaveBeenCalledWith('Alpha-Explora');
    expect(
      githubServiceMock.getOrganizationProvisioningContext,
    ).not.toHaveBeenCalled();
    expect(githubServiceMock.createRepo).toHaveBeenCalledWith(
      'installation-token',
      expect.objectContaining({ repoName: 'orders-api' }),
      'Alpha-Explora',
    );
  });

  /* Creation runs entirely on the org's GitHub App installation, so a session
   * with no OAuth token is not a failure. This used to throw, which meant a
   * user outside the enforced org — or one whose OAuth App was unapproved
   * under the org's third-party access policy — could not create a project
   * even though the App had `administration: write` on that org all along. */
  it('creates in the enforced org without any user OAuth token', async () => {
    githubServiceMock.getEnforcedOrg.mockReturnValue('Alpha-Explora');

    await service.createProject('user-1', 'tone', null, {
      repoName: 'orders-api',
      visibility: 'private',
      projectTypeId: 'nestjs-api',
      workflowRecipeId: 'backend-api-ci',
      serviceName: 'orders-api',
    });

    expect(
      githubServiceMock.getOrganizationProvisioningContextByLogin,
    ).toHaveBeenCalledWith('Alpha-Explora');
    expect(githubServiceMock.createRepo).toHaveBeenCalledWith(
      'installation-token',
      expect.objectContaining({ repoName: 'orders-api' }),
      'Alpha-Explora',
    );
  });

  it('records audit and notification events after project creation', async () => {
    const auditEventsService = {
      recordProjectEvent: jest.fn(),
    };
    const notificationEventsService = {
      record: jest.fn(),
    };
    const eventService = makeProjectsService(
      makeCatalogService(),
      githubService,
      makeProjectsRepository(),
      makeCiService(),
      projectDeploymentProvisioningService,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      makeProjectFeatureConfig(),
      undefined,
      undefined,
      undefined,
      auditEventsService,
      makeWorkspacesService(),
      notificationEventsService,
    );
    jest
      .spyOn(
        eventService as unknown as {
          pushWorkflowFile: (
            accessToken: string,
            owner: string,
            repo: string,
            filePath: string,
            content: string,
          ) => Promise<{ commitSha: string; commitUrl: string | null }>;
        },
        'pushWorkflowFile',
      )
      .mockResolvedValue({
        commitSha: 'commit-sha',
        commitUrl: 'https://github.com/tone/orders-api/commit/commit-sha',
      });

    await eventService.createProject('user-1', 'tone', 'oauth-token', {
      ownerType: 'organization',
      installationId: 12345,
      repoName: 'orders-api',
      visibility: 'private',
      projectTypeId: 'nestjs-api',
      workflowRecipeId: 'backend-api-ci',
      serviceName: 'orders-api',
      servicePath: '.',
      nodeVersion: '24',
      coverageThreshold: 80,
    });

    expect(auditEventsService.recordProjectEvent).toHaveBeenCalledWith(
      expect.objectContaining({
        actorUserId: 'user-1',
        projectId: 'project-1',
        eventCode: 'project_created',
      }),
    );
    expect(notificationEventsService.record).toHaveBeenCalledWith(
      expect.objectContaining({
        userId: 'user-1',
        projectId: 'project-1',
        eventCode: 'project_created',
      }),
    );
  });

  it('records audit and notification events when project quota blocks creation', async () => {
    const usageQuotaService = {
      assertWithinLimit: jest.fn().mockRejectedValue(
        new BadRequestException({
          message: 'Usage quota exceeded',
          limitCode: 'projects',
        }),
      ),
    };
    const auditEventsService = {
      recordProjectEvent: jest.fn(),
    };
    const notificationEventsService = {
      record: jest.fn(),
    };
    const quotaService = makeProjectsService(
      makeCatalogService(),
      githubService,
      makeProjectsRepository(),
      makeCiService(),
      projectDeploymentProvisioningService,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      makeProjectFeatureConfig(),
      undefined,
      undefined,
      usageQuotaService,
      auditEventsService,
      makeWorkspacesService(),
      notificationEventsService,
    );

    await expect(
      quotaService.createProject('user-1', 'tone', 'oauth-token', {
        repoName: 'orders-api',
        visibility: 'private',
        projectTypeId: 'nestjs-api',
        workflowRecipeId: 'backend-api-ci',
        serviceName: 'orders-api',
        servicePath: '.',
        nodeVersion: '24',
        coverageThreshold: 80,
      }),
    ).rejects.toThrow('Usage quota exceeded');

    expect(githubServiceMock.createRepo).not.toHaveBeenCalled();
    expect(auditEventsService.recordProjectEvent).toHaveBeenCalledWith(
      expect.objectContaining({
        actorUserId: 'user-1',
        projectId: null,
        eventCode: 'quota_blocked',
      }),
    );
    expect(notificationEventsService.record).toHaveBeenCalledWith(
      expect.objectContaining({
        userId: 'user-1',
        projectId: null,
        eventCode: 'quota_blocked',
      }),
    );
  });

  it('attaches created projects to the default workspace when available', async () => {
    const projectsRepository =
      makeProjectsRepository() as jest.Mocked<ProjectsRepository>;
    const workspacesService =
      makeWorkspacesService() as jest.Mocked<WorkspacesService>;
    const workspaceService = makeProjectsService(
      makeCatalogService(),
      githubService,
      projectsRepository,
      makeCiService(),
      projectDeploymentProvisioningService,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      workspacesService,
    );

    jest
      .spyOn(
        workspaceService as unknown as {
          pushWorkflowFile: (
            accessToken: string,
            owner: string,
            repo: string,
            filePath: string,
            content: string,
          ) => Promise<{ commitSha: string; commitUrl: string | null }>;
        },
        'pushWorkflowFile',
      )
      .mockResolvedValue({
        commitSha: 'commit-sha',
        commitUrl: 'https://github.com/tone/orders-api/commit/commit-sha',
      });

    await workspaceService.createProject('user-1', 'tone', 'oauth-token', {
      ownerType: 'organization',
      installationId: 12345,
      repoName: 'orders-api',
      visibility: 'private',
      projectTypeId: 'nestjs-api',
      workflowRecipeId: 'backend-api-ci',
      serviceName: 'orders-api',
    });

    expect(workspacesService.getMyWorkspaces).toHaveBeenCalledWith('user-1');
    expect(projectsRepository.create).toHaveBeenCalledWith(
      expect.objectContaining({ workspaceId: 'workspace-1' }),
    );
  });

  it.each(['oauth-token', null])(
    'requires an organization for repository creation with session token %s',
    async (token) => {
      await expect(
        service.createProject('user-1', 'tone', token, {
          repoName: 'orders-api',
          visibility: 'private',
          projectTypeId: 'nestjs-api',
          workflowRecipeId: 'backend-api-ci',
          serviceName: 'orders-api',
        }),
      ).rejects.toMatchObject({
        response: { code: 'GITHUB_ORGANIZATION_REQUIRED' },
      });
      expect(githubServiceMock.createRepo).not.toHaveBeenCalled();
    },
  );

  it('passes selected workspace id into project listing', async () => {
    const projectsRepository =
      makeProjectsRepository() as jest.Mocked<ProjectsRepository>;
    const listService = makeProjectsService(
      makeCatalogService(),
      githubService,
      projectsRepository,
      makeCiService(),
      projectDeploymentProvisioningService,
    );

    await listService.listProjects('user-1', 25, 'workspace-1');

    expect(projectsRepository.listByUser).toHaveBeenCalledWith(
      'user-1',
      25,
      'workspace-1',
    );
  });

  it('maps is_owner to a viewer-relative isOwner so admin/manager-visible projects are distinguishable from owned ones', async () => {
    const projectsRepository = {
      listByUser: jest.fn().mockResolvedValue([
        {
          id: 'project-own',
          user_id: 'user-1',
          repo_full_name: 'tone/orders-api',
          template_id: 'be-nestjs',
          service_name: 'orders-api',
          workflow_path: '.github/workflows/ci.yml',
          status: 'provisioned',
          github_commit_sha: null,
          github_commit_url: null,
          failure_reason: null,
          repo_url: null,
          visibility: 'private',
          repo_shape: 'single-app',
          project_type_id: 'nestjs-api',
          workflow_recipe_id: 'backend-api-ci',
          project_options: {},
          workspace_id: null,
          is_owner: true,
          created_at: '2026-06-05T00:00:00.000Z',
          updated_at: '2026-06-05T00:00:00.000Z',
        },
        {
          id: 'project-other',
          user_id: 'user-2',
          repo_full_name: 'antoneeeeems/iuyyxfgfuy',
          template_id: 'be-nestjs',
          service_name: 'iuyyxfgfuy',
          workflow_path: '.github/workflows/ci.yml',
          status: 'provisioned',
          github_commit_sha: null,
          github_commit_url: null,
          failure_reason: null,
          repo_url: null,
          visibility: 'private',
          repo_shape: 'single-app',
          project_type_id: 'nestjs-api',
          workflow_recipe_id: 'backend-api-ci',
          project_options: {},
          workspace_id: null,
          is_owner: false,
          created_at: '2026-06-05T00:00:00.000Z',
          updated_at: '2026-06-05T00:00:00.000Z',
        },
      ]),
    } as unknown as jest.Mocked<ProjectsRepository>;
    const listService = makeProjectsService(
      makeCatalogService(),
      githubService,
      projectsRepository,
      makeCiService(),
      projectDeploymentProvisioningService,
    );

    const result = await listService.listProjects('admin-1', 25);

    expect(result.items).toEqual([
      expect.objectContaining({ id: 'project-own', isOwner: true }),
      expect.objectContaining({ id: 'project-other', isOwner: false }),
    ]);
  });

  it('omits Vercel deploy jobs for frontend single-repo creation', async () => {
    await service.createProject('user-1', 'tone', 'oauth-token', {
      ownerType: 'organization',
      installationId: 12345,
      repoName: 'orders-ui',
      visibility: 'private',
      projectTypeId: 'react-app',
      workflowRecipeId: 'backend-api-ci',
      serviceName: 'orders-ui',
      servicePath: 'apps/web',
      deploymentProvisioning: {
        enabled: true,
        targets: [
          {
            slot: 'frontend',
            provider: 'vercel',
            ownershipMode: 'byo',
            projectName: 'orders-ui-test',
            rootDirectory: 'apps/web',
            providerConnectionId: 'connection-1',
            env: [],
          },
        ],
      },
    });

    const packageWorkflow = (
      (
        service as unknown as {
          pushWorkflowFile: jest.Mock;
        }
      ).pushWorkflowFile.mock.calls as Array<
        [string, string, string, string, string]
      >
    ).find(([, , , path]) => path.endsWith('20-alphaci-package.yml'));

    expect(packageWorkflow?.[4]).not.toContain('deploy-vercel-frontend-test');
    expect(packageWorkflow?.[4]).toContain('deploy-vercel-frontend-uat');
    expect(packageWorkflow?.[4]).toContain('deploy-vercel-frontend-main');
    expect(packageWorkflow?.[4]).toContain('vercel-deploy.yml');
    expect(packageWorkflow?.[4]).toContain('VERCEL_FRONTEND_TOKEN');
  });

  it('emits managed Vercel deploy jobs for frontend single-repo creation', async () => {
    await service.createProject('user-1', 'tone', 'oauth-token', {
      ownerType: 'organization',
      installationId: 12345,
      repoName: 'orders-ui',
      visibility: 'private',
      projectTypeId: 'react-app',
      workflowRecipeId: 'backend-api-ci',
      serviceName: 'orders-ui',
      servicePath: 'apps/web',
      deploymentProvisioning: {
        enabled: true,
        targets: [
          {
            slot: 'frontend',
            provider: 'vercel',
            ownershipMode: 'flowci_managed',
            projectName: 'orders-ui-test',
            rootDirectory: 'apps/web',
            env: [],
          },
        ],
      },
    });

    const packageWorkflow = (
      (
        service as unknown as {
          pushWorkflowFile: jest.Mock;
        }
      ).pushWorkflowFile.mock.calls as Array<
        [string, string, string, string, string]
      >
    ).find(([, , , path]) => path.endsWith('20-alphaci-package.yml'));

    expect(packageWorkflow?.[4]).not.toContain('deploy-vercel-frontend-test');
    expect(packageWorkflow?.[4]).toContain('deploy-vercel-frontend-uat');
    expect(packageWorkflow?.[4]).toContain('deploy-vercel-frontend-main');
    expect(packageWorkflow?.[4]).toContain('vercel-deploy.yml');
    expect(packageWorkflow?.[4]).toContain('VERCEL_FRONTEND_TOKEN');
  });

  it('emits Vercel deploy jobs for frontend single-repo setup', async () => {
    await service.setupProject('user-1', 'oauth-token', {
      repoFullName: 'tone/orders-ui',
      templateId: 'be-nestjs',
      serviceName: 'orders-ui',
      servicePath: 'apps/web',
      nodeVersion: '24',
      coverageThreshold: 80,
      deploymentProvisioning: {
        enabled: true,
        targets: [
          {
            slot: 'frontend',
            provider: 'vercel',
            ownershipMode: 'byo',
            projectName: 'orders-ui-test',
            rootDirectory: 'apps/web',
            providerConnectionId: 'connection-1',
            env: [],
          },
        ],
      },
    });

    const packageWorkflow = (
      (
        service as unknown as {
          pushWorkflowFile: jest.Mock;
        }
      ).pushWorkflowFile.mock.calls as Array<
        [string, string, string, string, string]
      >
    ).find(([, , , path]) => path.endsWith('20-alphaci-package.yml'));

    expect(packageWorkflow?.[4]).not.toContain('deploy-vercel-frontend-test');
    expect(packageWorkflow?.[4]).toContain('deploy-vercel-frontend-uat');
    expect(packageWorkflow?.[4]).toContain('deploy-vercel-frontend-main');
    expect(packageWorkflow?.[4]).toContain('vercel-deploy.yml');
    expect(packageWorkflow?.[4]).toContain('VERCEL_FRONTEND_TOKEN');
  });

  /*
   * ONBOARDING AN EXISTING REPOSITORY (2026-08-18).
   *
   * Four defects this pins shut: the commit branch was hardcoded to 'main' so
   * any repo on `master` failed; a failed setup left ALPHACI_TOKEN behind in
   * somebody's repository; SonarCloud config was overwritten without asking;
   * and `uat` was never created, so the staging and promotion half of the
   * pipeline stayed dormant with no error anywhere.
   */
  describe('setupProject: existing repositories', () => {
    function pushedBranches(): string[] {
      const calls = (service as unknown as { pushWorkflowFile: jest.Mock })
        .pushWorkflowFile.mock.calls as unknown[][];
      // (token, owner, repo, path, content, message, branch)
      return calls.map((call) => call[6] as string);
    }

    it('commits to the repository OWN default branch, not a hardcoded main', async () => {
      githubServiceMock.getRepo = jest
        .fn()
        .mockResolvedValue({ defaultBranch: 'master' });

      await service.setupProject('user-1', 'oauth-token', {
        repoFullName: 'tone/orders-api',
        templateId: 'be-nestjs',
        serviceName: 'orders-api',
      });

      const branches = pushedBranches();
      expect(branches.length).toBeGreaterThan(0);
      expect(new Set(branches)).toEqual(new Set(['master']));
    });

    it('falls back to main when the default branch cannot be read', async () => {
      githubServiceMock.getRepo = jest.fn().mockRejectedValue(new Error('403'));

      await service.setupProject('user-1', 'oauth-token', {
        repoFullName: 'tone/orders-api',
        templateId: 'be-nestjs',
        serviceName: 'orders-api',
      });

      expect(new Set(pushedBranches())).toEqual(new Set(['main']));
    });

    it('creates uat from the default branch so the staging half can run', async () => {
      githubServiceMock.getRepo = jest
        .fn()
        .mockResolvedValue({ defaultBranch: 'master' });

      await service.setupProject('user-1', 'oauth-token', {
        repoFullName: 'tone/orders-api',
        templateId: 'be-nestjs',
        serviceName: 'orders-api',
      });

      expect(githubServiceMock.createBranch).toHaveBeenCalledWith(
        expect.any(String),
        'tone',
        'orders-api',
        'uat',
        'master',
      );
    });

    it('leaves an existing uat branch alone', async () => {
      githubServiceMock.branchExists = jest.fn().mockResolvedValue(true);

      await service.setupProject('user-1', 'oauth-token', {
        repoFullName: 'tone/orders-api',
        templateId: 'be-nestjs',
        serviceName: 'orders-api',
      });

      expect(githubServiceMock.createBranch).not.toHaveBeenCalled();
    });

    it('still completes when uat cannot be created — a main-only pipeline beats no pipeline', async () => {
      githubServiceMock.createBranch = jest
        .fn()
        .mockRejectedValue(new Error('protected'));

      await expect(
        service.setupProject('user-1', 'oauth-token', {
          repoFullName: 'tone/orders-api',
          templateId: 'be-nestjs',
          serviceName: 'orders-api',
        }),
      ).resolves.toBeDefined();
    });

    it('does not overwrite SonarCloud secrets the repository already has', async () => {
      githubServiceMock.listActionsSecretNames = jest
        .fn()
        .mockResolvedValue(new Set(['SONAR_TOKEN']));

      await service.setupProject('user-1', 'oauth-token', {
        repoFullName: 'tone/orders-api',
        templateId: 'be-nestjs',
        serviceName: 'orders-api',
      });

      const written = githubServiceMock.setActionsSecret.mock.calls.map(
        (call) => call[3] as string,
      );
      expect(written).not.toContain('SONAR_TOKEN');
      expect(written).not.toContain('SONAR_PROJECT_KEY');
    });

    /*
     * A managed Render release job takes AlphaCI's address only from this
     * secret, and the shared release workflow refuses to run without it.
     */
    it('installs the same three AlphaCI secrets the create paths install', async () => {
      await service.setupProject('user-1', 'oauth-token', {
        repoFullName: 'tone/orders-api',
        templateId: 'be-nestjs',
        serviceName: 'orders-api',
      });

      const written = githubServiceMock.setActionsSecretStrict.mock.calls.map(
        (call) => call[3] as string,
      );
      expect(written).toEqual(
        expect.arrayContaining([
          'ALPHACI_TOKEN',
          'ALPHACI_REPORT_URL',
          'ALPHACI_API_URL',
        ]),
      );
    });

    it('removes the secrets it wrote when the push fails', async () => {
      (service as unknown as { pushWorkflowFile: jest.Mock }).pushWorkflowFile =
        jest.fn().mockRejectedValue(new Error('branch not found'));

      await expect(
        service.setupProject('user-1', 'oauth-token', {
          repoFullName: 'tone/orders-api',
          templateId: 'be-nestjs',
          serviceName: 'orders-api',
        }),
      ).rejects.toThrow();

      const removed = githubServiceMock.deleteActionsSecret.mock.calls.map(
        (call) => call[3] as string,
      );
      expect(removed).toEqual(
        expect.arrayContaining([
          'ALPHACI_TOKEN',
          'ALPHACI_REPORT_URL',
          'ALPHACI_API_URL',
        ]),
      );
    });

    it('never deletes SONAR secrets on cleanup — it may not have written them', async () => {
      (service as unknown as { pushWorkflowFile: jest.Mock }).pushWorkflowFile =
        jest.fn().mockRejectedValue(new Error('nope'));

      await expect(
        service.setupProject('user-1', 'oauth-token', {
          repoFullName: 'tone/orders-api',
          templateId: 'be-nestjs',
          serviceName: 'orders-api',
        }),
      ).rejects.toThrow();

      const removed = githubServiceMock.deleteActionsSecret.mock.calls.map(
        (call) => call[3] as string,
      );
      expect(removed).not.toContain('SONAR_TOKEN');
    });

    it('reports the original failure, not a cleanup error', async () => {
      (service as unknown as { pushWorkflowFile: jest.Mock }).pushWorkflowFile =
        jest.fn().mockRejectedValue(new Error('branch not found'));
      githubServiceMock.deleteActionsSecret = jest
        .fn()
        .mockRejectedValue(new Error('no secrets:write'));

      await expect(
        service.setupProject('user-1', 'oauth-token', {
          repoFullName: 'tone/orders-api',
          templateId: 'be-nestjs',
          serviceName: 'orders-api',
        }),
      ).rejects.toThrow('branch not found');
    });
  });

  it('uses a linked GitHub App installation token for existing private repo setup without provider provisioning', async () => {
    const result = await service.setupProject('user-1', null, {
      repoFullName: 'tone/orders-api',
      templateId: 'be-nestjs',
      serviceName: 'orders-api',
    });

    expect(
      githubServiceMock.getInstallationAccessTokenForUserRepo,
    ).toHaveBeenCalledWith('user-1', 'tone/orders-api');
    expect(githubServiceMock.setActionsSecretStrict).toHaveBeenCalledWith(
      'app-token',
      'tone',
      'orders-api',
      'ALPHACI_TOKEN',
      'flowci-token',
    );
    expect(
      projectDeploymentProvisioningService.provisionForProject,
    ).not.toHaveBeenCalled();
    expect(result.deploymentProvisioning.status).toBe('skipped');
  });

  it('rejects Setup-flow attachment of a repo outside the enforced org', async () => {
    githubServiceMock.getEnforcedOrg.mockReturnValue('Alpha-Explora');

    await expect(
      service.setupProject('user-1', 'oauth-token', {
        repoFullName: 'some-other-org/external-repo',
        templateId: 'be-nestjs',
        serviceName: 'external-repo',
      }),
    ).rejects.toThrow(
      "repoFullName must belong to the Alpha-Explora organization. 'some-other-org' is not allowed for new Setup-flow attachments.",
    );
    expect(githubServiceMock.setActionsSecretStrict).not.toHaveBeenCalled();
  });

  it('allows Setup-flow attachment when the repo owner case-insensitively matches the enforced org', async () => {
    githubServiceMock.getEnforcedOrg.mockReturnValue('Alpha-Explora');

    const result = await service.setupProject('user-1', null, {
      repoFullName: 'alpha-explora/orders-api',
      templateId: 'be-nestjs',
      serviceName: 'orders-api',
    });

    expect(result.repoFullName).toBe('alpha-explora/orders-api');
  });

  it('provisions centralized deployment targets during GitHub project creation', async () => {
    projectDeploymentProvisioningService.provisionForProject.mockResolvedValueOnce(
      {
        status: 'completed',
        targets: [
          {
            slot: 'backend',
            provider: 'render',
            ownershipMode: 'flowci_managed',
            deploymentStrategy: 'render_image_pushed',
            status: 'created',
            deploymentTargetId: 'target-1',
            providerProjectId: 'srv-1',
            providerProjectName: 'orders-api-test',
            providerMetadata: {},
            errorSummary: null,
            env: [],
          },
        ],
      },
    );

    const result = await service.createProject(
      'user-1',
      'tone',
      'oauth-token',
      {
        ownerType: 'organization',
        installationId: 12345,
        repoName: 'orders-api',
        visibility: 'private',
        projectTypeId: 'nestjs-api',
        workflowRecipeId: 'backend-api-ci',
        serviceName: 'orders-api',
        deploymentProvisioning: {
          enabled: true,
          targets: [
            {
              slot: 'backend',
              provider: 'render',
              ownershipMode: 'flowci_managed',
              projectName: 'orders-api-uat',
            },
          ],
        },
      },
    );

    expect(
      projectDeploymentProvisioningService.provisionForProject,
    ).toHaveBeenCalledWith({
      projectId: 'project-1',
      userId: 'user-1',
      repoFullName: 'tone/orders-api',
      githubAccessToken: 'installation-token',
      request: {
        enabled: true,
        targets: [
          {
            slot: 'backend',
            provider: 'render',
            ownershipMode: 'flowci_managed',
            projectName: 'orders-api-uat',
          },
        ],
      },
    });
    expect(result.deploymentProvisioning.status).toBe('completed');
  });

  it('defaults backend repo creation to managed Render provisioning when the UI sends no deployment request', async () => {
    await service.createProject('user-1', 'tone', 'oauth-token', {
      ownerType: 'organization',
      installationId: 12345,
      repoName: 'orders-api',
      visibility: 'private',
      projectTypeId: 'nestjs-api',
      workflowRecipeId: 'backend-api-ci',
      serviceName: 'orders-api',
    });

    expect(
      projectDeploymentProvisioningService.provisionForProject,
    ).toHaveBeenCalledWith(
      expect.objectContaining({
        projectId: 'project-1',
        userId: 'user-1',
        repoFullName: 'tone/orders-api',
        githubAccessToken: 'installation-token',
        request: {
          enabled: true,
          targets: [
            expect.objectContaining({
              slot: 'backend',
              provider: 'render',
              ownershipMode: 'flowci_managed',
              projectName: 'orders-api-uat',
              branchName: 'uat',
              rootDirectory: '.',
              renderDeployMethod: 'managed_image',
              renderRuntime: 'docker',
              renderInstanceType: 'free',
            }),
          ],
        },
      }),
    );

    const packageWorkflow = (
      (
        service as unknown as {
          pushWorkflowFile: jest.Mock;
        }
      ).pushWorkflowFile.mock.calls as Array<
        [string, string, string, string, string]
      >
    ).find(([, , , path]) => path.endsWith('20-alphaci-package.yml'));

    expect(packageWorkflow?.[4]).not.toContain('deploy-render-backend-test');
    expect(packageWorkflow?.[4]).toContain('deploy-render-backend-uat');
    expect(packageWorkflow?.[4]).toContain('deploy-render-backend-main');
    // dev is local: it builds and runs the full quality stage, and deploys
    // nowhere, so it must not generate a deploy job pointed at a service that
    // does not exist.
    expect(packageWorkflow?.[4]).not.toContain('deploy-render-backend-dev');
    // The deploy job asks the platform to release and carries no hosting
    // credential; a Render key in a customer repository would reach every
    // service on the account.
    expect(packageWorkflow?.[4]).toContain('release.yml@');
    expect(packageWorkflow?.[4]).not.toMatch(/secrets\.RENDER/);
    expect(githubServiceMock.createBranch).toHaveBeenCalledWith(
      'installation-token',
      'tone',
      'orders-api',
      'dev',
      'main',
    );
    expect(githubServiceMock.createBranch).toHaveBeenCalledWith(
      'installation-token',
      'tone',
      'orders-api',
      'uat',
      'main',
    );
    expect(githubServiceMock.createBranch).not.toHaveBeenCalledWith(
      'installation-token',
      'tone',
      'orders-api',
      'test',
      'main',
    );
    expect(githubServiceMock.ensurePullRequestProtection.mock.calls).toEqual([
      [
        'installation-token',
        'tone',
        'orders-api',
        'dev',
        { seedStatusChecks: ['env-guard'] },
      ],
      [
        'installation-token',
        'tone',
        'orders-api',
        'uat',
        { seedStatusChecks: ['env-guard'] },
      ],
      [
        'installation-token',
        'tone',
        'orders-api',
        'main',
        { seedStatusChecks: ['env-guard'] },
      ],
    ]);
  });

  it('forces BYO provisioning requests onto centralized hosting and drops connection ids', async () => {
    await service.createProject('user-1', 'tone', 'oauth-token', {
      ownerType: 'organization',
      installationId: 12345,
      repoName: 'orders-api',
      visibility: 'private',
      projectTypeId: 'nestjs-api',
      workflowRecipeId: 'backend-api-ci',
      serviceName: 'orders-api',
      deploymentProvisioning: {
        enabled: true,
        targets: [
          {
            slot: 'backend',
            provider: 'render',
            ownershipMode: 'byo',
            providerConnectionId: 'connection-1',
            projectName: 'orders-api-test',
          },
        ],
      },
    });

    const request = (
      projectDeploymentProvisioningService.provisionForProject.mock
        .calls[0] as [{ request: { targets: Array<Record<string, unknown>> } }]
    )[0].request;
    expect(request.targets[0]?.['ownershipMode']).toBe('flowci_managed');
    expect(request.targets[0]).not.toHaveProperty('providerConnectionId');
  });

  it('reports provisioning failures without failing project creation', async () => {
    projectDeploymentProvisioningService.provisionForProject.mockResolvedValueOnce(
      {
        status: 'failed',
        targets: [
          {
            slot: 'backend',
            provider: 'render',
            status: 'failed',
            deploymentTargetId: null,
            providerProjectId: null,
            providerProjectName: null,
            errorSummary: 'Render service could not be created: 401',
            env: [],
          },
        ],
      },
    );

    const result = await service.createProject(
      'user-1',
      'tone',
      'oauth-token',
      {
        ownerType: 'organization',
        installationId: 12345,
        repoName: 'orders-api',
        visibility: 'private',
        projectTypeId: 'nestjs-api',
        workflowRecipeId: 'backend-api-ci',
        serviceName: 'orders-api',
        deploymentProvisioning: {
          enabled: true,
          targets: [
            {
              slot: 'backend',
              provider: 'render',
              ownershipMode: 'flowci_managed',
              projectName: 'orders-api-test',
            },
          ],
        },
      },
    );

    expect(result.repoFullName).toBe('tone/orders-api');
    expect(result.status).toBe('provisioned');
    expect(result.deploymentProvisioning.status).toBe('failed');
  });

  it('records the actual staged workflow path even when a custom outputFileName is supplied', async () => {
    const result = await service.createProject(
      'user-1',
      'tone',
      'oauth-token',
      {
        ownerType: 'organization',
        installationId: 12345,
        repoName: 'orders-api',
        visibility: 'private',
        projectTypeId: 'nestjs-api',
        workflowRecipeId: 'backend-api-ci',
        serviceName: 'orders-api',
        outputFileName: 'ci.yml',
      },
    );

    expect(result.workflowPath).toBe('.github/workflows/00-alphaci-access.yml');
  });

  it("dispatches the catalog shape ID 'multi' to the multi-repo flow (two repos)", async () => {
    const result = await service.createProject(
      'user-1',
      'tone',
      'oauth-token',
      {
        ownerType: 'organization',
        installationId: 12345,
        repoName: 'orders',
        visibility: 'private',
        repoShape: 'multi',
        projectTypeId: 'nestjs-api',
        workflowRecipeId: 'backend-api-ci',
        serviceName: 'orders-backend',
        multiRepoConfig: {
          backend: {
            projectTypeId: 'nestjs-api',
            workflowRecipeId: 'backend-api-ci',
            serviceName: 'orders-backend',
            servicePath: 'backend/',
          },
          frontend: {
            projectTypeId: 'nestjs-api',
            workflowRecipeId: 'backend-api-ci',
            serviceName: 'orders-frontend',
            servicePath: 'frontend/',
          },
        },
      },
    );

    expect(githubServiceMock.createRepo).toHaveBeenCalledTimes(2);
    expect(githubServiceMock.createRepo).toHaveBeenNthCalledWith(
      1,
      'installation-token',
      expect.objectContaining({ repoName: 'orders-be' }),
      'tone',
    );
    expect(githubServiceMock.createRepo).toHaveBeenNthCalledWith(
      2,
      'installation-token',
      expect.objectContaining({ repoName: 'orders-fe' }),
      'tone',
    );
    expect(result.secondaryRepoFullName).toBeDefined();
    expect(
      projectDeploymentProvisioningService.provisionForProject,
    ).toHaveBeenCalledWith(
      expect.objectContaining({
        request: expect.objectContaining({
          enabled: true,
          targets: [
            expect.objectContaining({
              slot: 'backend',
              provider: 'render',
              ownershipMode: 'flowci_managed',
              renderDeployMethod: 'managed_image',
            }),
          ],
        }),
      }),
    );
  });

  it("renders the monorepo scaffold for the catalog shape ID 'mono'", async () => {
    await service.createProject('user-1', 'tone', 'oauth-token', {
      ownerType: 'organization',
      installationId: 12345,
      repoName: 'orders',
      visibility: 'private',
      repoShape: 'mono',
      projectTypeId: 'nestjs-api',
      workflowRecipeId: 'backend-api-ci',
      serviceName: 'orders-platform',
    });

    const pushedPaths = (
      pushWorkflowFileSpy.mock.calls as unknown as Array<
        [string, string, string, string, string]
      >
    ).map((call) => call[3]);
    expect(pushedPaths).toContain('packages/core/package.json');

    const readmeContent = (
      pushWorkflowFileSpy.mock.calls as unknown as Array<
        [string, string, string, string, string]
      >
    ).find((call) => call[3] === 'README.md')?.[4];
    expect(readmeContent).toContain(
      'Created by ALPHACI as a NestJS API monorepo workspace.',
    );
    expect(readmeContent).toContain('`packages/core/` contains');
  });

  it('normalizes legacy project type IDs when creating starter files', async () => {
    await service.createProject('user-1', 'tone', 'oauth-token', {
      ownerType: 'organization',
      installationId: 12345,
      repoName: 'orders',
      visibility: 'private',
      projectTypeId: 'nestjs-api',
      workflowRecipeId: 'backend-api-ci',
      serviceName: 'orders-api',
    });

    const pushedPaths = (
      pushWorkflowFileSpy.mock.calls as unknown as Array<
        [string, string, string, string, string]
      >
    ).map((call) => call[3]);
    expect(pushedPaths).toContain('src/main.ts');
    expect(pushedPaths).toContain('src/app.module.ts');

    const readmeContent = (
      pushWorkflowFileSpy.mock.calls as unknown as Array<
        [string, string, string, string, string]
      >
    ).find((call) => call[3] === 'README.md')?.[4];
    expect(readmeContent).toContain(
      'Created by ALPHACI as a NestJS API standalone repository.',
    );
    expect(readmeContent).toContain('`src/main.ts` boots the NestJS app.');
  });

  it('pushes variant-suffixed workflow files for the microservices shape so the slots do not collide', async () => {
    await service.createProject('user-1', 'tone', 'oauth-token', {
      ownerType: 'organization',
      installationId: 12345,
      repoName: 'orders',
      visibility: 'private',
      repoShape: 'microservices',
      projectTypeId: 'nestjs-api',
      workflowRecipeId: 'backend-api-ci',
      serviceName: 'orders-backend',
      microservicesConfig: {
        backend: {
          projectTypeId: 'nestjs-api',
          workflowRecipeId: 'backend-api-ci',
          serviceName: 'orders-backend',
          servicePath: 'backend/',
        },
        frontend: {
          projectTypeId: 'nestjs-api',
          workflowRecipeId: 'backend-api-ci',
          serviceName: 'orders-frontend',
          servicePath: 'frontend/',
        },
      },
    });

    const pushedPaths = (
      pushWorkflowFileSpy.mock.calls as unknown as Array<
        [string, string, string, string, string]
      >
    ).map((call) => call[3]);

    expect(pushedPaths).toEqual(
      expect.arrayContaining([
        '.github/workflows/00-alphaci-access-backend.yml',
        '.github/workflows/10-alphaci-quality-backend.yml',
        '.github/workflows/20-alphaci-package-backend.yml',
        '.github/workflows/00-alphaci-access-frontend.yml',
        '.github/workflows/10-alphaci-quality-frontend.yml',
        '.github/workflows/20-alphaci-package-frontend.yml',
      ]),
    );
    // The unsuffixed paths would mean one slot overwrote the other.
    expect(pushedPaths).not.toContain(
      '.github/workflows/00-alphaci-access.yml',
    );
    expect(pushedPaths).not.toContain(
      '.github/workflows/10-alphaci-quality.yml',
    );
    expect(pushedPaths).not.toContain(
      '.github/workflows/20-alphaci-package.yml',
    );
    expect(
      projectDeploymentProvisioningService.provisionForProject,
    ).toHaveBeenCalledWith(
      expect.objectContaining({
        request: expect.objectContaining({
          enabled: true,
          targets: [
            expect.objectContaining({
              slot: 'backend',
              provider: 'render',
              ownershipMode: 'flowci_managed',
              renderDeployMethod: 'managed_image',
            }),
          ],
        }),
      }),
    );
  });

  it('aggregates a project overview from stored project, workflow, target, env, CI token, and history data', async () => {
    const overviewRepos = makeOverviewReadRepositories();
    const projectsRepository = {
      create: jest.fn(),
      findByIdAndUser: jest.fn().mockResolvedValue({
        id: 'project-1',
        user_id: 'user-1',
        repo_full_name: 'tone/orders-api',
        template_id: 'be-nestjs',
        service_name: 'orders-api',
        workflow_path: '.github/workflows/00-alphaci-access.yml',
        status: 'provisioned',
        github_commit_sha: 'abc123456789',
        github_commit_url:
          'https://github.com/tone/orders-api/commit/abc123456789',
        failure_reason: null,
        repo_url: 'https://github.com/tone/orders-api',
        visibility: 'private',
        repo_shape: 'mono',
        project_type_id: 'nestjs-api',
        workflow_recipe_id: 'backend-api-ci',
        project_options: {
          workflowFiles: [
            {
              stage: 'access',
              name: 'ALPHACI 1 Access',
              path: '.github/workflows/00-alphaci-access.yml',
              gated: true,
            },
            {
              stage: 'quality',
              name: 'ALPHACI 2 Quality',
              path: '.github/workflows/10-alphaci-quality.yml',
              gated: true,
            },
          ],
          lint: true,
        },
        created_at: '2026-06-12T00:00:00.000Z',
        updated_at: '2026-06-12T00:00:00.000Z',
      }),
    };
    const overviewService = makeProjectsService(
      makeCatalogService(),
      githubService,
      projectsRepository,
      makeCiService(),
      projectDeploymentProvisioningService,
      overviewRepos.ciTokensRepository,
      overviewRepos.deploymentTargetsRepository,
      overviewRepos.envVarsRepository,
      overviewRepos.workflowHistoryRepository,
      overviewRepos.dashboardSnapshotsRepository,
      makeProjectFeatureConfig({ syncSnapshots: true }),
    );

    const overview = await overviewService.getProjectOverview(
      'project-1',
      'user-1',
    );

    expect(projectsRepository.findByIdAndUser).toHaveBeenCalledWith(
      'project-1',
      'user-1',
    );
    expect(overview.project).toMatchObject({
      id: 'project-1',
      repoFullName: 'tone/orders-api',
    });
    expect(overview.workflow.stageCount).toBe(2);
    expect(overview.workflow.files.map((file) => file.path)).toEqual([
      '.github/workflows/00-alphaci-access.yml',
      '.github/workflows/10-alphaci-quality.yml',
    ]);
    expect(overview.deploymentTargets.count).toBe(1);
    expect(overview.environment.items).toEqual([
      expect.objectContaining({ key: 'DATABASE_URL' }),
    ]);
    expect(overview.ciAuth).toMatchObject({
      status: 'active',
      tokenPresent: true,
    });
    expect(overview.health.checks).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ key: 'workflow_bundle', status: 'ok' }),
        expect.objectContaining({ key: 'ci_token', status: 'ok' }),
        expect.objectContaining({ key: 'deployment_targets', status: 'ok' }),
      ]),
    );
    expect(overview.health.summary).toBe('ok');
    expect(overview.capabilities.envProvisioning).toBe(true);
    expect(overview.capabilities.syncSnapshots).toBe(true);
    expect(overview.syncSnapshot).toEqual({
      enabled: true,
      mode: 'local_snapshot',
      latest: null,
    });
    expect(
      overviewRepos.dashboardSnapshotsRepository.findLatestByProject,
    ).toHaveBeenCalledWith('project-1');
    expect(
      overviewRepos.workflowHistoryRepository.listByUser,
    ).not.toHaveBeenCalled();
    expect(
      overviewRepos.workflowHistoryRepository.listForProjectIdentity,
    ).toHaveBeenCalledWith({
      userId: 'user-1',
      serviceName: 'orders-api',
      templateId: 'be-nestjs',
      limit: 5,
    });
  });

  it('lists project audit events from the audit service after ownership is verified', async () => {
    const projectsRepository = {
      create: jest.fn(),
      findByIdAndUser: jest.fn().mockResolvedValue({
        id: 'project-1',
        user_id: 'user-1',
      }),
    } as unknown as ProjectsRepository;
    const auditEventsService = {
      listProjectEvents: jest.fn().mockResolvedValue({
        enabled: true,
        items: [
          {
            id: 'audit-1',
            eventCode: 'workflow_pr_created',
            message: 'Workflow update PR created',
            actorUserId: 'user-1',
            actorLogin: 'octo',
            metadata: { pullRequestNumber: 42 },
            createdAt: '2026-06-14T00:00:00.000Z',
            scope: 'repository',
          },
        ],
        next: null,
      }),
    };
    const auditService = makeProjectsService(
      makeCatalogService(),
      githubService,
      projectsRepository,
      makeCiService(),
      projectDeploymentProvisioningService,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      makeProjectFeatureConfig({}),
      ...Array<undefined>(13),
      auditEventsService,
    );

    await expect(
      auditService.listProjectAuditEvents('project-1', 'user-1'),
    ).resolves.toEqual({
      enabled: true,
      items: [
        {
          id: 'audit-1',
          eventCode: 'workflow_pr_created',
          message: 'Workflow update PR created',
          actorUserId: 'user-1',
          actorLogin: 'octo',
          metadata: { pullRequestNumber: 42 },
          createdAt: '2026-06-14T00:00:00.000Z',
          scope: 'repository',
        },
      ],
      next: null,
    });
    expect(projectsRepository.findByIdAndUser).toHaveBeenCalledWith(
      'project-1',
      'user-1',
    );
    expect(auditEventsService.listProjectEvents).toHaveBeenCalledWith({
      projectId: 'project-1',
      deliveryProjectId: null,
      before: null,
    });
  });

  it('creates a local dashboard snapshot without calling live provider APIs', async () => {
    const overviewRepos = makeOverviewReadRepositories();
    overviewRepos.ciTokensRepository.findProjectTokenStatus.mockResolvedValue(
      null,
    );
    overviewRepos.envVarsRepository.listEnvMetadata.mockResolvedValue([]);
    overviewRepos.dashboardSnapshotsRepository.createSnapshot.mockResolvedValue(
      {
        id: 'snapshot-warning',
        projectId: 'project-1',
        status: 'warning',
        summary: {
          mode: 'local_snapshot',
          projectId: 'project-1',
        },
        findings: [
          {
            code: 'ci_token_missing',
            severity: 'warning',
            message: 'No project CI token is tracked.',
            source: 'local_snapshot',
          },
        ],
        startedAt: '2026-06-12T00:00:00.000Z',
        completedAt: '2026-06-12T00:00:01.000Z',
        createdBy: 'user-1',
        createdAt: '2026-06-12T00:00:01.000Z',
      },
    );
    const projectsRepository = {
      create: jest.fn(),
      findByIdAndUser: jest.fn().mockResolvedValue({
        id: 'project-1',
        user_id: 'user-1',
        repo_full_name: 'tone/orders-api',
        template_id: 'be-nestjs',
        service_name: 'orders-api',
        workflow_path: '.github/workflows/00-alphaci-access.yml',
        status: 'provisioned',
        github_commit_sha: 'abc123456789',
        github_commit_url:
          'https://github.com/tone/orders-api/commit/abc123456789',
        failure_reason: null,
        repo_url: 'https://github.com/tone/orders-api',
        visibility: 'private',
        repo_shape: 'mono',
        project_type_id: 'nestjs-api',
        workflow_recipe_id: 'backend-api-ci',
        project_options: {
          workflowFiles: [
            {
              stage: 'access',
              name: 'ALPHACI 1 Access',
              path: '.github/workflows/00-alphaci-access.yml',
              gated: true,
            },
          ],
        },
        created_at: '2026-06-12T00:00:00.000Z',
        updated_at: '2026-06-12T00:00:00.000Z',
      }),
    };
    const githubWithLiveChecks = {
      ...makeGithubService(),
      repoExists: jest.fn(),
    };
    const auditEventsService = {
      recordProjectEvent: jest.fn(),
    };
    const notificationEventsService = {
      record: jest.fn(),
    };
    const overviewService = makeProjectsService(
      makeCatalogService(),
      githubWithLiveChecks,
      projectsRepository,
      makeCiService(),
      projectDeploymentProvisioningService,
      overviewRepos.ciTokensRepository,
      overviewRepos.deploymentTargetsRepository,
      overviewRepos.envVarsRepository,
      overviewRepos.workflowHistoryRepository,
      overviewRepos.dashboardSnapshotsRepository,
      makeProjectFeatureConfig({ syncSnapshots: true }),
      undefined,
      undefined,
      undefined,
      auditEventsService,
      makeWorkspacesService(),
      notificationEventsService,
    );

    const result = await overviewService.syncProjectSnapshot(
      'project-1',
      'user-1',
    );

    expect(githubWithLiveChecks.repoExists).not.toHaveBeenCalled();
    expect(
      overviewRepos.dashboardSnapshotsRepository.createSnapshot,
    ).toHaveBeenCalledWith(
      expect.objectContaining({
        projectId: 'project-1',
        status: 'warning',
        createdBy: 'user-1',
        summary: expect.objectContaining({
          mode: 'local_snapshot',
          projectId: 'project-1',
          ciTokenStatus: 'missing',
          envVarCount: 0,
        }),
        findings: expect.arrayContaining([
          expect.objectContaining({ code: 'ci_token_missing' }),
          expect.objectContaining({ code: 'env_metadata_empty' }),
        ]),
      }),
    );
    expect(result.snapshot.status).toBe('warning');
    expect(result.overview.syncSnapshot.latest).toMatchObject({
      id: 'snapshot-warning',
    });
    expect(auditEventsService.recordProjectEvent).toHaveBeenCalledWith(
      expect.objectContaining({
        actorUserId: 'user-1',
        projectId: 'project-1',
        eventCode: 'project_snapshot_synced',
      }),
    );
    expect(notificationEventsService.record).toHaveBeenCalledWith(
      expect.objectContaining({
        userId: 'user-1',
        projectId: 'project-1',
        eventCode: 'project_snapshot_synced',
      }),
    );
  });

  it('maps existing project options into workflow settings when no settings row exists', async () => {
    const overviewRepos = makeOverviewReadRepositories();
    const projectsRepository = {
      create: jest.fn(),
      findByIdAndUser: jest.fn().mockResolvedValue({
        id: 'project-1',
        user_id: 'user-1',
        repo_full_name: 'tone/orders-api',
        template_id: 'be-nestjs',
        service_name: 'orders-api',
        workflow_path: '.github/workflows/00-alphaci-access.yml',
        status: 'provisioned',
        github_commit_sha: 'abc123456789',
        github_commit_url:
          'https://github.com/tone/orders-api/commit/abc123456789',
        failure_reason: null,
        repo_url: 'https://github.com/tone/orders-api',
        visibility: 'private',
        repo_shape: 'mono',
        project_type_id: 'nestjs-api',
        workflow_recipe_id: 'backend-api-ci',
        project_options: {
          servicePath: 'apps/api',
          nodeVersion: '22',
          coverageThreshold: 90,
          tests: { lint: true, security: true },
        },
        created_at: '2026-06-12T00:00:00.000Z',
        updated_at: '2026-06-12T00:00:00.000Z',
      }),
    };
    const previewService = makeProjectsService(
      makeCatalogService(),
      githubService,
      projectsRepository,
      makeCiService(),
      projectDeploymentProvisioningService,
      overviewRepos.ciTokensRepository,
      overviewRepos.deploymentTargetsRepository,
      overviewRepos.envVarsRepository,
      overviewRepos.workflowHistoryRepository,
      overviewRepos.dashboardSnapshotsRepository,
      makeProjectFeatureConfig({ workflowSettingsPreview: true }),
      overviewRepos.workflowSettingsRepository,
    );

    const result = await previewService.getWorkflowSettings(
      'project-1',
      'user-1',
    );

    expect(
      overviewRepos.workflowSettingsRepository.findByProject,
    ).toHaveBeenCalledWith('project-1');
    expect(result).toMatchObject({
      source: 'project_options',
      settings: {
        servicePath: 'apps/api',
        nodeVersion: '22',
        coverageThreshold: 90,
        packageManager: 'npm',
      },
    });
  });

  it('previews the three staged workflow files without writing to GitHub', async () => {
    const overviewRepos = makeOverviewReadRepositories();
    const projectsRepository = {
      listProjectEnvironments: jest.fn().mockResolvedValue([]),
      create: jest.fn(),
      findByIdAndUser: jest.fn().mockResolvedValue({
        id: 'project-1',
        user_id: 'user-1',
        repo_full_name: 'tone/orders-api',
        template_id: 'be-nestjs',
        service_name: 'orders-api',
        workflow_path: '.github/workflows/00-alphaci-access.yml',
        status: 'provisioned',
        github_commit_sha: 'abc123456789',
        github_commit_url:
          'https://github.com/tone/orders-api/commit/abc123456789',
        failure_reason: null,
        repo_url: 'https://github.com/tone/orders-api',
        visibility: 'private',
        repo_shape: 'mono',
        project_type_id: 'nestjs-api',
        workflow_recipe_id: 'backend-api-ci',
        project_options: {
          workflowFiles: [
            {
              stage: 'access',
              name: 'ALPHACI 1 Access',
              path: '.github/workflows/00-alphaci-access.yml',
              gated: true,
            },
          ],
        },
        created_at: '2026-06-12T00:00:00.000Z',
        updated_at: '2026-06-12T00:00:00.000Z',
      }),
    };
    const githubWithWrites = {
      ...makeGithubService(),
      pushWorkflowFile: jest.fn(),
      createBranch: jest.fn(),
    };
    const previewService = makeProjectsService(
      makeCatalogService(),
      githubWithWrites,
      projectsRepository,
      makeCiService(),
      projectDeploymentProvisioningService,
      overviewRepos.ciTokensRepository,
      overviewRepos.deploymentTargetsRepository,
      overviewRepos.envVarsRepository,
      overviewRepos.workflowHistoryRepository,
      overviewRepos.dashboardSnapshotsRepository,
      makeProjectFeatureConfig({ workflowSettingsPreview: true }),
      overviewRepos.workflowSettingsRepository,
    );

    const result = await previewService.previewWorkflowSettings(
      'project-1',
      'user-1',
      { nodeVersion: '24', coverageThreshold: 85 },
    );

    expect(githubWithWrites.createBranch).not.toHaveBeenCalled();
    expect(githubWithWrites.pushWorkflowFile).not.toHaveBeenCalled();
    expect(
      result.workflowFiles.map((file: { path: string }) => file.path),
    ).toEqual([
      '.github/workflows/00-alphaci-access.yml',
      '.github/workflows/10-alphaci-quality.yml',
      '.github/workflows/20-alphaci-package.yml',
      '.github/workflows/05-alphaci-env-guard.yml',
    ]);
    expect(result.workflowFiles[0]?.yaml).toContain('ALPHACI 1 Access');
    expect(result.diffSummary).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          path: '.github/workflows/00-alphaci-access.yml',
          status: 'changed',
        }),
        expect.objectContaining({
          path: '.github/workflows/10-alphaci-quality.yml',
          status: 'new',
        }),
      ]),
    );
    expect(result.validationWarnings).toEqual([]);
  });

  it('returns a validation warning for an invalid coverage threshold preview', async () => {
    const overviewRepos = makeOverviewReadRepositories();
    const projectsRepository = {
      create: jest.fn(),
      findByIdAndUser: jest.fn().mockResolvedValue({
        id: 'project-1',
        user_id: 'user-1',
        repo_full_name: 'tone/orders-api',
        template_id: 'be-nestjs',
        service_name: 'orders-api',
        workflow_path: '.github/workflows/00-alphaci-access.yml',
        status: 'provisioned',
        github_commit_sha: 'abc123456789',
        github_commit_url: null,
        failure_reason: null,
        repo_url: 'https://github.com/tone/orders-api',
        visibility: 'private',
        repo_shape: 'mono',
        project_type_id: 'nestjs-api',
        workflow_recipe_id: 'backend-api-ci',
        project_options: {},
        created_at: '2026-06-12T00:00:00.000Z',
        updated_at: '2026-06-12T00:00:00.000Z',
      }),
    };
    const previewService = makeProjectsService(
      makeCatalogService(),
      githubService,
      projectsRepository,
      makeCiService(),
      projectDeploymentProvisioningService,
      overviewRepos.ciTokensRepository,
      overviewRepos.deploymentTargetsRepository,
      overviewRepos.envVarsRepository,
      overviewRepos.workflowHistoryRepository,
      overviewRepos.dashboardSnapshotsRepository,
      makeProjectFeatureConfig({ workflowSettingsPreview: true }),
      overviewRepos.workflowSettingsRepository,
    );

    const result = await previewService.previewWorkflowSettings(
      'project-1',
      'user-1',
      { coverageThreshold: 150 },
    );

    expect(result.workflowFiles).toEqual([]);
    expect(result.validationWarnings).toEqual([
      expect.objectContaining({
        field: 'coverageThreshold',
        message: 'Coverage threshold must be between 0 and 100.',
      }),
    ]);
  });

  it('creates a workflow update branch, writes all staged files, creates a PR, and stores request metadata', async () => {
    const overviewRepos = makeOverviewReadRepositories();
    const projectsRepository = {
      listProjectEnvironments: jest.fn().mockResolvedValue([]),
      create: jest.fn(),
      findAppRole: jest.fn().mockResolvedValue('admin'),
      findByIdAndUser: jest.fn().mockResolvedValue({
        id: 'project-1',
        user_id: 'user-1',
        repo_full_name: 'tone/orders-api',
        template_id: 'be-nestjs',
        service_name: 'orders-api',
        workflow_path: '.github/workflows/00-alphaci-access.yml',
        status: 'provisioned',
        github_commit_sha: 'abc123456789',
        github_commit_url: null,
        failure_reason: null,
        repo_url: 'https://github.com/tone/orders-api',
        visibility: 'private',
        repo_shape: 'mono',
        project_type_id: 'nestjs-api',
        workflow_recipe_id: 'backend-api-ci',
        project_options: {
          workflowFiles: [
            {
              stage: 'access',
              name: 'ALPHACI 1 Access',
              path: '.github/workflows/00-alphaci-access.yml',
              gated: true,
            },
          ],
        },
        created_at: '2026-06-12T00:00:00.000Z',
        updated_at: '2026-06-12T00:00:00.000Z',
      }),
    } as unknown as ProjectsRepository;
    const githubWrites = makeGithubService() as unknown as GithubService & {
      createBranch: jest.Mock;
      putFileContent: jest.Mock;
      createPullRequest: jest.Mock;
      branchExists: jest.Mock;
    };
    githubWrites.branchExists.mockImplementation(
      (_t: string, _o: string, _r: string, b: string) =>
        Promise.resolve(b === 'dev' || b === 'uat'),
    );
    const auditEventsService = {
      recordProjectEvent: jest.fn().mockResolvedValue(undefined),
    };
    const notificationEventsService = {
      record: jest.fn().mockResolvedValue(undefined),
    };
    const prService = makeProjectsService(
      makeCatalogService(),
      githubWrites,
      projectsRepository,
      makeCiService(),
      projectDeploymentProvisioningService,
      overviewRepos.ciTokensRepository,
      overviewRepos.deploymentTargetsRepository,
      overviewRepos.envVarsRepository,
      overviewRepos.workflowHistoryRepository,
      overviewRepos.dashboardSnapshotsRepository,
      makeProjectFeatureConfig({
        workflowSettingsPreview: true,
        workflowUpdatePr: true,
      }),
      overviewRepos.workflowSettingsRepository,
      overviewRepos.workflowUpdateRequestsRepository,
      undefined,
      auditEventsService,
      undefined,
      notificationEventsService,
    );

    const result = await prService.createWorkflowUpdatePullRequest(
      'project-1',
      'user-1',
      null,
      { nodeVersion: '24', coverageThreshold: 85 },
    );

    expect(githubWrites.createBranch).toHaveBeenCalledWith(
      'app-token',
      'tone',
      'orders-api',
      expect.stringMatching(/^alphaci\/workflow-update-\d{14}$/),
      'dev',
    );
    expect(githubWrites.putFileContent).toHaveBeenCalledTimes(4);
    const putFileContentCalls = githubWrites.putFileContent.mock.calls as Array<
      [string, string, string, string, string, string, string]
    >;
    expect(putFileContentCalls.map((call) => call[3])).toEqual([
      '.github/workflows/00-alphaci-access.yml',
      '.github/workflows/10-alphaci-quality.yml',
      '.github/workflows/20-alphaci-package.yml',
      '.github/workflows/05-alphaci-env-guard.yml',
    ]);
    expect(githubWrites.createPullRequest).toHaveBeenCalledWith(
      'app-token',
      'tone',
      'orders-api',
      expect.objectContaining({
        title: 'Update ALPHACI workflow configuration',
        head: expect.stringMatching(/^alphaci\/workflow-update-\d{14}$/),
        base: 'dev',
        body: expect.stringContaining(
          'Runtime environment values are not included.',
        ),
      }),
    );
    expect(
      overviewRepos.workflowUpdateRequestsRepository.createRequest,
    ).toHaveBeenCalledWith(
      expect.objectContaining({
        projectId: 'project-1',
        requestedBy: 'user-1',
        status: 'created',
        pullRequestNumber: 42,
        pullRequestUrl: 'https://github.com/tone/orders-api/pull/42',
      }),
    );
    expect(auditEventsService.recordProjectEvent).toHaveBeenCalledWith({
      actorUserId: 'user-1',
      projectId: 'project-1',
      eventCode: 'workflow_pr_created',
      message: 'Workflow update PR created',
      metadata: expect.objectContaining({
        pullRequestNumber: 42,
        pullRequestUrl: 'https://github.com/tone/orders-api/pull/42',
        branchName: result.branchName,
        baseBranch: 'dev',
      }),
    });
    expect(notificationEventsService.record).toHaveBeenCalledWith({
      userId: 'user-1',
      projectId: 'project-1',
      eventCode: 'workflow_pr_created',
      title: 'Workflow update PR created',
      body: expect.stringContaining('Workflow update PR #42'),
    });
    expect(result).toMatchObject({
      pullRequestNumber: 42,
      pullRequestUrl: 'https://github.com/tone/orders-api/pull/42',
      workflowPath: '.github/workflows/00-alphaci-access.yml',
    });
  });

  it('never targets the repository default branch: dev, else uat, else 409', async () => {
    const overviewRepos = makeOverviewReadRepositories();
    const projectsRepository = {
      listProjectEnvironments: jest.fn().mockResolvedValue([]),
      create: jest.fn(),
      findAppRole: jest.fn().mockResolvedValue('admin'),
      findByIdAndUser: jest.fn().mockResolvedValue({
        id: 'project-1',
        user_id: 'user-1',
        repo_full_name: 'tone/orders-api',
        template_id: 'be-nestjs',
        service_name: 'orders-api',
        workflow_path: '.github/workflows/00-alphaci-access.yml',
        status: 'provisioned',
        github_commit_sha: 'abc123456789',
        github_commit_url: null,
        failure_reason: null,
        repo_url: 'https://github.com/tone/orders-api',
        visibility: 'private',
        repo_shape: 'mono',
        project_type_id: 'nestjs-api',
        workflow_recipe_id: 'backend-api-ci',
        project_options: {},
        created_at: '2026-06-12T00:00:00.000Z',
        updated_at: '2026-06-12T00:00:00.000Z',
      }),
    };
    const githubWrites = makeGithubService() as unknown as GithubService & {
      createBranch: jest.Mock;
      createPullRequest: jest.Mock;
      branchExists: jest.Mock;
    };
    const build = () =>
      makeProjectsService(
        makeCatalogService(),
        githubWrites,
        projectsRepository,
        makeCiService(),
        projectDeploymentProvisioningService,
        overviewRepos.ciTokensRepository,
        overviewRepos.deploymentTargetsRepository,
        overviewRepos.envVarsRepository,
        overviewRepos.workflowHistoryRepository,
        overviewRepos.dashboardSnapshotsRepository,
        makeProjectFeatureConfig({
          workflowSettingsPreview: true,
          workflowUpdatePr: true,
        }),
        overviewRepos.workflowSettingsRepository,
        overviewRepos.workflowUpdateRequestsRepository,
      );

    // uat only -> uat (the repository default branch, master, is never used)
    githubWrites.branchExists.mockImplementation(
      (_t: string, _o: string, _r: string, b: string) =>
        Promise.resolve(b === 'uat'),
    );
    const result = await build().createWorkflowUpdatePullRequest(
      'project-1',
      'user-1',
      null,
      {},
    );
    expect(githubWrites.createBranch).toHaveBeenCalledWith(
      'app-token',
      'tone',
      'orders-api',
      result.branchName,
      'uat',
    );
    expect(githubWrites.createPullRequest).toHaveBeenCalledWith(
      'app-token',
      'tone',
      'orders-api',
      expect.objectContaining({ base: 'uat' }),
    );

    // neither -> 409, and nothing is written
    githubWrites.createBranch.mockClear();
    githubWrites.branchExists.mockResolvedValue(false);
    await expect(
      build().createWorkflowUpdatePullRequest('project-1', 'user-1', null, {}),
    ).rejects.toBeInstanceOf(ConflictException);
    expect(githubWrites.createBranch).not.toHaveBeenCalled();
  });

  it('adds the CODEOWNERS file to the workflow update pull request of an organization repository', async () => {
    const overviewRepos = makeOverviewReadRepositories();
    const projectsRepository = {
      listProjectEnvironments: jest.fn().mockResolvedValue([]),
      create: jest.fn(),
      findAppRole: jest.fn().mockResolvedValue('admin'),
      findByIdAndUser: jest.fn().mockResolvedValue({
        id: 'project-1',
        user_id: 'user-1',
        repo_full_name: 'tone/orders-api',
        template_id: 'be-nestjs',
        service_name: 'orders-api',
        workflow_path: '.github/workflows/00-alphaci-access.yml',
        status: 'provisioned',
        github_commit_sha: 'abc123456789',
        github_commit_url: null,
        failure_reason: null,
        repo_url: 'https://github.com/tone/orders-api',
        visibility: 'private',
        repo_shape: 'mono',
        project_type_id: 'nestjs-api',
        workflow_recipe_id: 'backend-api-ci',
        project_options: {},
        created_at: '2026-06-12T00:00:00.000Z',
        updated_at: '2026-06-12T00:00:00.000Z',
      }),
    };
    const githubWrites = makeGithubService() as unknown as GithubService & {
      putFileContent: jest.Mock;
      createPullRequest: jest.Mock;
      branchExists: jest.Mock;
      isOrganizationAccount: jest.Mock;
    };
    githubWrites.isOrganizationAccount.mockResolvedValue(true);
    githubWrites.branchExists.mockImplementation(
      (_t: string, _o: string, _r: string, b: string) =>
        Promise.resolve(b === 'dev'),
    );
    const service = makeProjectsService(
      makeCatalogService(),
      githubWrites,
      projectsRepository,
      makeCiService(),
      projectDeploymentProvisioningService,
      overviewRepos.ciTokensRepository,
      overviewRepos.deploymentTargetsRepository,
      overviewRepos.envVarsRepository,
      overviewRepos.workflowHistoryRepository,
      overviewRepos.dashboardSnapshotsRepository,
      makeProjectFeatureConfig({
        workflowSettingsPreview: true,
        workflowUpdatePr: true,
      }),
      overviewRepos.workflowSettingsRepository,
      overviewRepos.workflowUpdateRequestsRepository,
    );

    const result = await service.createWorkflowUpdatePullRequest(
      'project-1',
      'user-1',
      null,
      {},
    );

    const calls = githubWrites.putFileContent.mock.calls as Array<
      [string, string, string, string, string, string, string]
    >;
    const codeowners = calls.find((call) => call[3] === '.github/CODEOWNERS');
    expect(codeowners?.[5]).toBe(result.branchName);
    expect(codeowners?.[4]).toContain(
      '/.github/workflows/ @tone/alphaci-pipeline-owners',
    );
    expect(codeowners?.[4]).toContain(
      '/.github/CODEOWNERS @tone/alphaci-pipeline-owners',
    );
    expect(githubWrites.createPullRequest).toHaveBeenCalledWith(
      'app-token',
      'tone',
      'orders-api',
      expect.objectContaining({
        body: expect.stringContaining('.github/CODEOWNERS'),
      }),
    );
  });

  const roleGateService = (
    role: string | undefined,
    project: unknown,
    github: GithubService,
  ) => {
    const overviewRepos = makeOverviewReadRepositories();
    const projectsRepository = {
      listProjectEnvironments: jest.fn().mockResolvedValue([]),
      create: jest.fn(),
      findAppRole: jest.fn().mockResolvedValue(role),
      findByIdAndUser: jest.fn().mockResolvedValue(project),
    };
    const service = makeProjectsService(
      makeCatalogService(),
      github,
      projectsRepository,
      makeCiService(),
      projectDeploymentProvisioningService,
      overviewRepos.ciTokensRepository,
      overviewRepos.deploymentTargetsRepository,
      overviewRepos.envVarsRepository,
      overviewRepos.workflowHistoryRepository,
      overviewRepos.dashboardSnapshotsRepository,
      makeProjectFeatureConfig({
        workflowSettingsPreview: true,
        workflowUpdatePr: true,
      }),
      overviewRepos.workflowSettingsRepository,
      overviewRepos.workflowUpdateRequestsRepository,
    );
    return { service, projectsRepository };
  };
  const provisionedProject = {
    id: 'project-1',
    user_id: 'user-1',
    repo_full_name: 'tone/orders-api',
    template_id: 'be-nestjs',
    service_name: 'orders-api',
    workflow_path: '.github/workflows/00-alphaci-access.yml',
    status: 'provisioned',
    github_commit_sha: 'abc123456789',
    github_commit_url: null,
    failure_reason: null,
    repo_url: 'https://github.com/tone/orders-api',
    visibility: 'private',
    repo_shape: 'mono',
    project_type_id: 'nestjs-api',
    workflow_recipe_id: 'backend-api-ci',
    project_options: {},
    created_at: '2026-06-12T00:00:00.000Z',
    updated_at: '2026-06-12T00:00:00.000Z',
  };

  it.each(['member', 'lead', 'admin'])(
    'lets %s open the workflow PR, against dev and never main',
    async (role) => {
      const githubWrites = makeGithubService() as unknown as GithubService & {
        createPullRequest: jest.Mock;
        branchExists: jest.Mock;
      };
      githubWrites.branchExists.mockResolvedValue(true);
      const { service } = roleGateService(
        role,
        provisionedProject,
        githubWrites,
      );
      await service.createWorkflowUpdatePullRequest(
        'project-1',
        'user-1',
        null,
        {},
      );
      expect(githubWrites.createPullRequest).toHaveBeenCalledWith(
        'app-token',
        'tone',
        'orders-api',
        expect.objectContaining({ base: 'dev' }),
      );
    },
  );

  it.each(['qa', undefined])(
    'refuses the workflow PR for role %s with PROJECT_ROLE_FORBIDDEN before GitHub',
    async (role) => {
      const githubWrites = makeGithubService() as unknown as GithubService & {
        createBranch: jest.Mock;
      };
      const { service } = roleGateService(
        role,
        provisionedProject,
        githubWrites,
      );
      const error = await service
        .createWorkflowUpdatePullRequest('project-1', 'user-1', null, {})
        .catch((e: unknown) => e);
      expect(error).toBeInstanceOf(ForbiddenException);
      expect((error as ForbiddenException).getResponse()).toMatchObject({
        code: 'PROJECT_ROLE_FORBIDDEN',
      });
      expect(githubWrites.createBranch).not.toHaveBeenCalled();
    },
  );

  it('refuses a member the workflow PR when only uat exists (feature -> uat), and lets a lead through', async () => {
    const onlyUat = (role: string) => {
      const githubWrites = makeGithubService() as unknown as GithubService & {
        createBranch: jest.Mock;
        createPullRequest: jest.Mock;
        branchExists: jest.Mock;
      };
      githubWrites.branchExists.mockImplementation(
        (_t: string, _o: string, _r: string, branch: string) =>
          Promise.resolve(branch === 'uat'),
      );
      return {
        githubWrites,
        ...roleGateService(role, provisionedProject, githubWrites),
      };
    };

    const member = onlyUat('member');
    const error = await member.service
      .createWorkflowUpdatePullRequest('project-1', 'user-1', null, {})
      .catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ForbiddenException);
    expect((error as ForbiddenException).getResponse()).toMatchObject({
      code: 'PROJECT_ROLE_FORBIDDEN',
    });
    expect(member.githubWrites.createBranch).not.toHaveBeenCalled();

    const lead = onlyUat('lead');
    await lead.service.createWorkflowUpdatePullRequest(
      'project-1',
      'user-1',
      null,
      {},
    );
    expect(lead.githubWrites.createPullRequest).toHaveBeenCalledWith(
      'app-token',
      'tone',
      'orders-api',
      expect.objectContaining({ base: 'uat' }),
    );
  });

  it('answers 404 for an invisible project before the role is read', async () => {
    const { service, projectsRepository } = roleGateService(
      'lead',
      null,
      makeGithubService(),
    );
    await expect(
      service.createWorkflowUpdatePullRequest('project-1', 'user-2', null, {}),
    ).rejects.toBeInstanceOf(NotFoundException);
    expect(projectsRepository.findAppRole).not.toHaveBeenCalled();
  });

  it('returns a clean error when GitHub rejects workflow update PR creation', async () => {
    const overviewRepos = makeOverviewReadRepositories();
    const projectsRepository = {
      listProjectEnvironments: jest.fn().mockResolvedValue([]),
      create: jest.fn(),
      findAppRole: jest.fn().mockResolvedValue('admin'),
      findByIdAndUser: jest.fn().mockResolvedValue({
        id: 'project-1',
        user_id: 'user-1',
        repo_full_name: 'tone/orders-api',
        template_id: 'be-nestjs',
        service_name: 'orders-api',
        workflow_path: '.github/workflows/00-alphaci-access.yml',
        status: 'provisioned',
        github_commit_sha: 'abc123456789',
        github_commit_url: null,
        failure_reason: null,
        repo_url: 'https://github.com/tone/orders-api',
        visibility: 'private',
        repo_shape: 'mono',
        project_type_id: 'nestjs-api',
        workflow_recipe_id: 'backend-api-ci',
        project_options: {},
        created_at: '2026-06-12T00:00:00.000Z',
        updated_at: '2026-06-12T00:00:00.000Z',
      }),
    };
    const githubWrites = makeGithubService() as unknown as GithubService & {
      createPullRequest: jest.Mock;
      branchExists: jest.Mock;
    };
    githubWrites.branchExists.mockResolvedValue(true);
    githubWrites.createPullRequest.mockRejectedValueOnce(
      new Error('GitHub pull request creation failed (422): Validation Failed'),
    );
    const prService = makeProjectsService(
      makeCatalogService(),
      githubWrites,
      projectsRepository,
      makeCiService(),
      projectDeploymentProvisioningService,
      overviewRepos.ciTokensRepository,
      overviewRepos.deploymentTargetsRepository,
      overviewRepos.envVarsRepository,
      overviewRepos.workflowHistoryRepository,
      overviewRepos.dashboardSnapshotsRepository,
      makeProjectFeatureConfig({
        workflowSettingsPreview: true,
        workflowUpdatePr: true,
      }),
      overviewRepos.workflowSettingsRepository,
      overviewRepos.workflowUpdateRequestsRepository,
    );

    await expect(
      prService.createWorkflowUpdatePullRequest(
        'project-1',
        'user-1',
        null,
        {},
      ),
    ).rejects.toThrow(
      'GitHub could not create the workflow update pull request.',
    );
  });

  it('throws not found when overview is requested for a project outside the user scope', async () => {
    const overviewRepos = makeOverviewReadRepositories();
    const overviewService = makeProjectsService(
      makeCatalogService(),
      githubService,
      { create: jest.fn(), findByIdAndUser: jest.fn().mockResolvedValue(null) },
      makeCiService(),
      projectDeploymentProvisioningService,
      overviewRepos.ciTokensRepository,
      overviewRepos.deploymentTargetsRepository,
      overviewRepos.envVarsRepository,
      overviewRepos.workflowHistoryRepository,
      overviewRepos.dashboardSnapshotsRepository,
      makeProjectFeatureConfig({ syncSnapshots: true }),
    );

    await expect(
      overviewService.getProjectOverview('project-1', 'user-2'),
    ).rejects.toThrow('Project not found');
  });

  it('disconnects an owned project through the repository (default, no GitHub call)', async () => {
    const projectsRepository = {
      deleteByIdAndUser: jest.fn().mockResolvedValue(true),
      findByIdAndUser: jest.fn().mockResolvedValue({
        id: 'project-1',
        repo_full_name: 'tone/orders-api',
      }),
      findAppRole: jest.fn().mockResolvedValue('admin'),
    };
    const githubServiceSpy = makeGithubService();
    const disconnectService = makeProjectsService(
      makeCatalogService(),
      githubServiceSpy,
      projectsRepository,
      makeCiService(),
      projectDeploymentProvisioningService,
    );

    await expect(
      disconnectService.disconnectProject('project-1', 'user-1'),
    ).resolves.toEqual({ ok: true, githubRepoDeleted: false });
    // app_role is the sole authority now (persona-access.rules.ts):
    // visibility is checked with the default, role-aware predicate (no
    // allowedRoles), the caller's persona is read separately, and neither
    // deleteByIdAndUser nor the visibility lookup carries a stored-role
    // restriction any more.
    expect(projectsRepository.findByIdAndUser).toHaveBeenCalledWith(
      'project-1',
      'user-1',
    );
    expect(projectsRepository.findAppRole).toHaveBeenCalledWith('user-1');
    expect(projectsRepository.deleteByIdAndUser).toHaveBeenCalledWith(
      'project-1',
      'user-1',
    );
    expect(githubServiceSpy.deleteRepoForUser).not.toHaveBeenCalled();
  });

  it('throws not found when disconnecting a project outside the user scope', async () => {
    const disconnectService = makeProjectsService(
      makeCatalogService(),
      githubService,
      {
        findByIdAndUser: jest.fn().mockResolvedValue(null),
        deleteByIdAndUser: jest.fn().mockResolvedValue(false),
      },
      makeCiService(),
      projectDeploymentProvisioningService,
    );

    await expect(
      disconnectService.disconnectProject('project-1', 'user-2'),
    ).rejects.toThrow(NotFoundException);
  });

  it.each(['qa', 'member'] as const)(
    'is a 403 for a visible project when the caller persona is %s, even for a plain disconnect',
    async (appRole) => {
      const disconnectService = makeProjectsService(
        makeCatalogService(),
        githubService,
        {
          findByIdAndUser: jest.fn().mockResolvedValue({
            id: 'project-1',
            repo_full_name: 'tone/orders-api',
          }),
          findAppRole: jest.fn().mockResolvedValue(appRole),
          deleteByIdAndUser: jest.fn().mockResolvedValue(true),
        },
        makeCiService(),
        projectDeploymentProvisioningService,
      );

      const error = await disconnectService
        .disconnectProject('project-1', 'user-1')
        .catch((e: unknown) => e);

      expect(error).toBeInstanceOf(ForbiddenException);
      expect((error as ForbiddenException).getResponse()).toMatchObject({
        code: 'PROJECT_ROLE_FORBIDDEN',
      });
    },
  );

  describe('disconnectProject with deleteGithubRepo opt-in', () => {
    const buildService = (options: {
      githubServiceOverride?: Partial<{
        deleteRepoForUser: jest.Mock;
      }>;
      projectsRepositoryOverride?: Partial<{
        findByIdAndUser: jest.Mock;
        findAppRole: jest.Mock;
        deleteByIdAndUser: jest.Mock;
      }>;
      auditEventsService?: { recordProjectEvent: jest.Mock };
      notificationEventsService?: { record: jest.Mock };
    }) => {
      const githubServiceMock = {
        ...(makeGithubService() as unknown as Record<string, unknown>),
        ...options.githubServiceOverride,
      } as unknown as GithubService;
      const projectsRepository = {
        ...(makeProjectsRepository() as unknown as Record<string, unknown>),
        ...options.projectsRepositoryOverride,
      } as unknown as ProjectsRepository;

      const service = makeProjectsService(
        makeCatalogService(),
        githubServiceMock,
        projectsRepository,
        makeCiService(),
        projectDeploymentProvisioningService,
        undefined, // ciTokensRepository
        undefined, // deploymentTargetsRepository
        undefined, // envVarsRepository
        undefined, // workflowHistoryRepository
        undefined, // dashboardSnapshotsRepository
        undefined, // configService
        undefined, // workflowSettingsRepository
        undefined, // workflowUpdateRequestsRepository
        undefined, // usageQuotaService
        options.auditEventsService ?? undefined, // auditEventsService
        undefined, // workspacesService
        options.notificationEventsService ?? undefined, // notificationEventsService
        undefined, // workspaceAccessService — no longer consulted by disconnectProject
      );

      return { service, githubServiceMock, projectsRepository };
    };

    it('succeeds and calls GithubService.deleteRepoForUser when confirmRepoName matches', async () => {
      const auditEventsService = { recordProjectEvent: jest.fn() };
      const notificationEventsService = { record: jest.fn() };
      const { service, githubServiceMock, projectsRepository } = buildService({
        auditEventsService,
        notificationEventsService,
      });

      const result = await service.disconnectProject(
        'project-1',
        'user-1',
        { deleteGithubRepo: true, confirmRepoName: 'tone/orders-api' },
        'gh-token',
      );

      expect(result).toEqual({ ok: true, githubRepoDeleted: true });
      expect(githubServiceMock.deleteRepoForUser).toHaveBeenCalledWith(
        'gh-token',
        'tone',
        'orders-api',
      );
      // app_role is the authority (persona-access.rules.ts); visibility and
      // delete are no longer restricted by a stored workspace role.
      expect(projectsRepository.findByIdAndUser).toHaveBeenCalledWith(
        'project-1',
        'user-1',
      );
      expect(projectsRepository.findAppRole).toHaveBeenCalledWith('user-1');
      expect(projectsRepository.deleteByIdAndUser).toHaveBeenCalledWith(
        'project-1',
        'user-1',
      );
      expect(auditEventsService.recordProjectEvent).toHaveBeenCalledWith(
        expect.objectContaining({ eventCode: 'project_github_repo_deleted' }),
      );
    });

    it('rejects a mismatched confirmRepoName without ever calling GitHub, and audits the rejection', async () => {
      const auditEventsService = { recordProjectEvent: jest.fn() };
      const { service, githubServiceMock, projectsRepository } = buildService({
        auditEventsService,
      });

      await expect(
        service.disconnectProject(
          'project-1',
          'user-1',
          { deleteGithubRepo: true, confirmRepoName: 'wrong/name' },
          'gh-token',
        ),
      ).rejects.toThrow(BadRequestException);

      expect(githubServiceMock.deleteRepoForUser).not.toHaveBeenCalled();
      expect(projectsRepository.deleteByIdAndUser).not.toHaveBeenCalled();
      expect(auditEventsService.recordProjectEvent).toHaveBeenCalledWith(
        expect.objectContaining({
          eventCode: 'project_github_repo_delete_rejected',
          metadata: expect.objectContaining({
            reason: 'confirmation_mismatch',
          }),
        }),
      );
    });

    it('rejects deleteGithubRepo=true for a member-persona user via the app-layer pre-check (admin/lead only), and audits it', async () => {
      const auditEventsService = { recordProjectEvent: jest.fn() };
      const { service, githubServiceMock, projectsRepository } = buildService({
        projectsRepositoryOverride: {
          findAppRole: jest.fn().mockResolvedValue('member'),
        },
        auditEventsService,
      });

      const error = await service
        .disconnectProject(
          'project-1',
          'user-1',
          { deleteGithubRepo: true, confirmRepoName: 'tone/orders-api' },
          'gh-token',
        )
        .catch((e: unknown) => e);

      expect(error).toBeInstanceOf(ForbiddenException);
      expect((error as ForbiddenException).getResponse()).toMatchObject({
        code: 'PROJECT_ROLE_FORBIDDEN',
      });
      // Visibility was still resolved (this is a 403, not a 404) before the
      // persona check failed; nothing downstream ran.
      expect(projectsRepository.findByIdAndUser).toHaveBeenCalledWith(
        'project-1',
        'user-1',
      );
      expect(githubServiceMock.deleteRepoForUser).not.toHaveBeenCalled();
      expect(projectsRepository.deleteByIdAndUser).not.toHaveBeenCalled();
      expect(auditEventsService.recordProjectEvent).toHaveBeenCalledWith(
        expect.objectContaining({
          eventCode: 'project_github_repo_delete_rejected',
          metadata: expect.objectContaining({ reason: 'insufficient_role' }),
        }),
      );
    });

    it('is a 404, fail closed, when the project is not visible to this user at all', async () => {
      // Simulates a caller with no visibility into the project — global
      // admin / owner / active workspace member / assigned repository all
      // false. Fails closed to 404, never silently proceeding.
      const auditEventsService = { recordProjectEvent: jest.fn() };
      const { service, githubServiceMock, projectsRepository } = buildService({
        projectsRepositoryOverride: {
          findByIdAndUser: jest.fn().mockResolvedValue(null),
        },
        auditEventsService,
      });

      await expect(
        service.disconnectProject(
          'project-1',
          'user-1',
          { deleteGithubRepo: true, confirmRepoName: 'tone/orders-api' },
          'gh-token',
        ),
      ).rejects.toThrow(NotFoundException);

      expect(projectsRepository.findByIdAndUser).toHaveBeenCalledWith(
        'project-1',
        'user-1',
      );
      expect(projectsRepository.findAppRole).not.toHaveBeenCalled();
      expect(githubServiceMock.deleteRepoForUser).not.toHaveBeenCalled();
      expect(projectsRepository.deleteByIdAndUser).not.toHaveBeenCalled();
      expect(auditEventsService.recordProjectEvent).toHaveBeenCalledWith(
        expect.objectContaining({
          eventCode: 'project_github_repo_delete_rejected',
          metadata: expect.objectContaining({ reason: 'insufficient_role' }),
        }),
      );
    });

    /*
     * GitHub refused, so nothing changes.
     *
     * The old behaviour disconnected locally anyway and put the refusal in a
     * 200 the page never read. Two real deletions went that way: the
     * repositories stayed on GitHub, the projects vanished from ALPHACI, and
     * with them the only screen that could have retried.
     */
    it('keeps the project and fails with 409 when GitHub refuses the delete', async () => {
      const auditEventsService = { recordProjectEvent: jest.fn() };
      const { service, projectsRepository } = buildService({
        githubServiceOverride: {
          deleteRepoForUser: jest
            .fn()
            .mockRejectedValue(
              new GithubRepoDeleteError(
                'org_restricted',
                'The tone organization restricts which apps can act on its repositories.',
              ),
            ),
        },
        auditEventsService,
      });

      const error = await service
        .disconnectProject(
          'project-1',
          'user-1',
          { deleteGithubRepo: true, confirmRepoName: 'tone/orders-api' },
          'gh-token',
        )
        .catch((e: unknown) => e);

      expect(error).toBeInstanceOf(ConflictException);
      const body = (error as ConflictException).getResponse() as {
        code: string;
        message: string;
      };
      expect(body.code).toBe('org_restricted');
      expect(body.message).toContain('restricts which apps');
      expect(body.message).toContain('The project was kept');
      // The whole point: the project is not removed.
      expect(projectsRepository.deleteByIdAndUser).not.toHaveBeenCalled();
      // And the refusal is still recorded, so it reaches audit and notifications.
      expect(auditEventsService.recordProjectEvent).toHaveBeenCalledWith(
        expect.objectContaining({
          eventCode: 'project_github_repo_delete_failed',
        }),
      );
    });

    it('records a verified missing scope under its own event', async () => {
      const auditEventsService = { recordProjectEvent: jest.fn() };
      const { service, projectsRepository } = buildService({
        githubServiceOverride: {
          deleteRepoForUser: jest
            .fn()
            .mockRejectedValue(
              new GithubRepoDeleteError('missing_scope', 'No delete_repo.'),
            ),
        },
        auditEventsService,
      });

      await expect(
        service.disconnectProject(
          'project-1',
          'user-1',
          { deleteGithubRepo: true, confirmRepoName: 'tone/orders-api' },
          'gh-token',
        ),
      ).rejects.toBeInstanceOf(ConflictException);
      expect(projectsRepository.deleteByIdAndUser).not.toHaveBeenCalled();
      expect(auditEventsService.recordProjectEvent).toHaveBeenCalledWith(
        expect.objectContaining({
          eventCode: 'project_github_repo_delete_missing_scope',
        }),
      );
    });

    it('still disconnects when the user did not ask to delete on GitHub', async () => {
      const { service, githubServiceMock, projectsRepository } = buildService(
        {},
      );

      await expect(
        service.disconnectProject('project-1', 'user-1', undefined, 'gh-token'),
      ).resolves.toEqual({ ok: true, githubRepoDeleted: false });
      expect(githubServiceMock.deleteRepoForUser).not.toHaveBeenCalled();
      expect(projectsRepository.deleteByIdAndUser).toHaveBeenCalled();
    });

    it('keeps the project without calling GitHub when the session has no access token', async () => {
      const { service, githubServiceMock, projectsRepository } = buildService(
        {},
      );

      const error = await service
        .disconnectProject(
          'project-1',
          'user-1',
          { deleteGithubRepo: true, confirmRepoName: 'tone/orders-api' },
          null,
        )
        .catch((e: unknown) => e);

      expect(error).toBeInstanceOf(ConflictException);
      expect(
        ((error as ConflictException).getResponse() as { code: string }).code,
      ).toBe('token_rejected');
      expect(githubServiceMock.deleteRepoForUser).not.toHaveBeenCalled();
      expect(projectsRepository.deleteByIdAndUser).not.toHaveBeenCalled();
    });

    it('keeps the project and audits an "other" error when repo_full_name has no owner/repo split', async () => {
      const auditEventsService = { recordProjectEvent: jest.fn() };
      const { service, githubServiceMock, projectsRepository } = buildService({
        projectsRepositoryOverride: {
          findByIdAndUser: jest
            .fn()
            .mockResolvedValue({ id: 'project-1', repo_full_name: 'no-slash' }),
        },
        auditEventsService,
      });

      const error = await service
        .disconnectProject(
          'project-1',
          'user-1',
          { deleteGithubRepo: true, confirmRepoName: 'no-slash' },
          'gh-token',
        )
        .catch((e: unknown) => e);

      expect(error).toBeInstanceOf(ConflictException);
      expect(
        ((error as ConflictException).getResponse() as { code: string }).code,
      ).toBe('other');
      expect(githubServiceMock.deleteRepoForUser).not.toHaveBeenCalled();
      expect(projectsRepository.deleteByIdAndUser).not.toHaveBeenCalled();
      expect(auditEventsService.recordProjectEvent).toHaveBeenCalledWith(
        expect.objectContaining({
          eventCode: 'project_github_repo_delete_failed',
          metadata: expect.objectContaining({ code: 'other' }),
        }),
      );
    });
  });

  it('returns an empty sync summary when the user has no projects', async () => {
    const auditEventsService = {
      recordProjectEvent: jest.fn(),
    };
    const notificationEventsService = {
      record: jest.fn(),
    };
    const syncService = makeProjectsService(
      makeCatalogService(),
      githubService,
      { listByUser: jest.fn().mockResolvedValue([]) },
      makeCiService(),
      projectDeploymentProvisioningService,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      auditEventsService,
      undefined,
      notificationEventsService,
    );

    await expect(
      syncService.syncProjects('user-1', 'gh-token'),
    ).resolves.toEqual({
      orphaned: 0,
      reachable: 0,
      total: 0,
    });
    expect(auditEventsService.recordProjectEvent).toHaveBeenCalledWith(
      expect.objectContaining({
        actorUserId: 'user-1',
        projectId: null,
        eventCode: 'project_sync_completed',
        metadata: { orphaned: 0, reachable: 0, total: 0 },
      }),
    );
    expect(notificationEventsService.record).toHaveBeenCalledWith(
      expect.objectContaining({
        userId: 'user-1',
        projectId: null,
        eventCode: 'project_sync_completed',
      }),
    );
  });

  it('marks unreachable projects orphaned and reachable projects active during sync', async () => {
    const syncGithubService = {
      ...makeGithubService(),
      repoExists: jest
        .fn()
        .mockResolvedValueOnce(true)
        .mockResolvedValueOnce(false)
        .mockRejectedValueOnce(new Error('transient')),
    } as unknown as GithubService;
    const projectsRepository = {
      listByUser: jest.fn().mockResolvedValue([
        {
          id: 'project-1',
          user_id: 'user-1',
          repo_full_name: 'tone/orders-api',
        },
        {
          id: 'project-2',
          user_id: 'user-1',
          repo_full_name: 'tone/deleted-api',
        },
        {
          id: 'project-3',
          user_id: 'user-1',
          repo_full_name: 'tone/flaky-api',
        },
      ]),
      findAppRole: jest.fn().mockResolvedValue('member'),
      markOrphaned: jest.fn().mockResolvedValue(1),
      markReachable: jest.fn().mockResolvedValue(1),
    };
    const auditEventsService = {
      recordProjectEvent: jest.fn(),
    };
    const notificationEventsService = {
      record: jest.fn(),
    };
    const syncService = makeProjectsService(
      makeCatalogService(),
      syncGithubService,
      projectsRepository,
      makeCiService(),
      projectDeploymentProvisioningService,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      auditEventsService,
      undefined,
      notificationEventsService,
    );

    await expect(
      syncService.syncProjects('user-1', 'gh-token'),
    ).resolves.toEqual({
      orphaned: 1,
      reachable: 1,
      total: 3,
    });
    expect(projectsRepository.markReachable).toHaveBeenCalledWith(
      ['project-1'],
      'user-1',
    );
    expect(projectsRepository.markOrphaned).toHaveBeenCalledWith(
      ['project-2'],
      'user-1',
    );
    expect(auditEventsService.recordProjectEvent).toHaveBeenCalledWith(
      expect.objectContaining({
        actorUserId: 'user-1',
        projectId: null,
        eventCode: 'project_sync_completed',
        metadata: { orphaned: 1, reachable: 1, total: 3 },
      }),
    );
    expect(notificationEventsService.record).toHaveBeenCalledWith(
      expect.objectContaining({
        userId: 'user-1',
        projectId: null,
        eventCode: 'project_sync_completed',
      }),
    );
  });

  describe('syncProjects: projects owned by other people', () => {
    const buildSync = (role: string | undefined) => {
      const githubSvc = {
        ...makeGithubService(),
        // The caller's token cannot see anyone else's private repository.
        repoExists: jest.fn().mockResolvedValue(false),
      } as unknown as GithubService & { repoExists: jest.Mock };
      const projectsRepository = {
        listByUser: jest.fn().mockResolvedValue([
          { id: 'mine', user_id: 'user-1', repo_full_name: 'tone/mine' },
          { id: 'theirs', user_id: 'user-2', repo_full_name: 'tone/theirs' },
        ]),
        findAppRole: jest.fn().mockResolvedValue(role),
        markOrphaned: jest.fn().mockResolvedValue(1),
        markReachable: jest.fn().mockResolvedValue(0),
      };
      const service = makeProjectsService(
        makeCatalogService(),
        githubSvc,
        projectsRepository,
        makeCiService(),
        projectDeploymentProvisioningService,
      );
      return { service, githubSvc, projectsRepository };
    };

    it.each(['member', 'qa', undefined])(
      'a %s only ever checks and marks the rows they own',
      async (role) => {
        const { service, githubSvc, projectsRepository } = buildSync(role);
        await service.syncProjects('user-1', 'gh-token');
        expect(githubSvc.repoExists).toHaveBeenCalledTimes(1);
        expect(githubSvc.repoExists).toHaveBeenCalledWith(
          'gh-token',
          'tone/mine',
        );
        expect(projectsRepository.markOrphaned).toHaveBeenCalledWith(
          ['mine'],
          'user-1',
        );
      },
    );

    it.each(['lead', 'admin'])(
      'a %s may also mark rows they do not own',
      async (role) => {
        const { service, projectsRepository } = buildSync(role);
        await service.syncProjects('user-1', 'gh-token');
        expect(projectsRepository.markOrphaned).toHaveBeenCalledWith(
          expect.arrayContaining(['mine', 'theirs']),
          'user-1',
        );
      },
    );
  });

  describe('reconcileDeletedRepos', () => {
    it('returns an empty summary when there are no tracked projects', async () => {
      const reconcileGithubService = {
        ...makeGithubService(),
        getEnforcedOrg: jest.fn().mockReturnValue('Alpha-Explora'),
      } as unknown as GithubService;
      const projectsRepository = {
        listAllRepoFullNames: jest.fn().mockResolvedValue([]),
      };
      const reconcileService = makeProjectsService(
        makeCatalogService(),
        reconcileGithubService,
        projectsRepository,
        makeCiService(),
        projectDeploymentProvisioningService,
      );

      await expect(reconcileService.reconcileDeletedRepos()).resolves.toEqual({
        total: 0,
        checked: 0,
        deleted: 0,
        skipped: 0,
        outOfScope: 0,
      });
      expect(
        reconcileGithubService.getOrganizationProvisioningContextByLogin,
      ).toHaveBeenCalledWith('Alpha-Explora');
    });

    it('deletes confirmed-404 rows, skips inconclusive checks, and leaves reachable rows alone', async () => {
      const reconcileGithubService = {
        ...makeGithubService(),
        getEnforcedOrg: jest.fn().mockReturnValue('Alpha-Explora'),
        repoExists: jest
          .fn()
          // Alpha-Explora/reachable-api -> still exists, leave alone
          .mockResolvedValueOnce(true)
          // Alpha-Explora/gone-api -> confirmed 404, delete
          .mockResolvedValueOnce(false)
          // Alpha-Explora/flaky-api -> inconclusive (bad token/5xx/network), skip
          .mockRejectedValueOnce(new Error('502 from GitHub')),
      } as unknown as GithubService;
      const projectsRepository = {
        listAllRepoFullNames: jest.fn().mockResolvedValue([
          {
            id: 'project-1',
            repo_full_name: 'Alpha-Explora/reachable-api',
            user_id: 'user-1',
          },
          {
            id: 'project-2',
            repo_full_name: 'Alpha-Explora/gone-api',
            user_id: 'user-2',
          },
          {
            id: 'project-3',
            repo_full_name: 'Alpha-Explora/flaky-api',
            user_id: 'user-3',
          },
        ]),
        deleteByRepoFullName: jest
          .fn()
          .mockResolvedValue([{ id: 'project-2', user_id: 'user-2' }]),
      };
      const auditEventsService = { recordProjectEvent: jest.fn() };
      const notificationEventsService = { record: jest.fn() };
      const reconcileService = makeProjectsService(
        makeCatalogService(),
        reconcileGithubService,
        projectsRepository,
        makeCiService(),
        projectDeploymentProvisioningService,
        undefined,
        undefined,
        undefined,
        undefined,
        undefined,
        undefined,
        undefined,
        undefined,
        undefined,
        auditEventsService,
        undefined,
        notificationEventsService,
      );

      await expect(reconcileService.reconcileDeletedRepos()).resolves.toEqual({
        total: 3,
        checked: 3,
        deleted: 1,
        skipped: 1,
        outOfScope: 0,
      });

      expect(projectsRepository.deleteByRepoFullName).toHaveBeenCalledTimes(1);
      expect(projectsRepository.deleteByRepoFullName).toHaveBeenCalledWith(
        'Alpha-Explora/gone-api',
      );
      expect(auditEventsService.recordProjectEvent).toHaveBeenCalledWith(
        expect.objectContaining({
          actorUserId: 'user-2',
          // Same FK reasoning as the webhook path: projectId is null, the
          // deleted id travels in metadata instead.
          projectId: null,
          eventCode: 'project_deleted_reconciliation',
          metadata: expect.objectContaining({
            repoFullName: 'Alpha-Explora/gone-api',
            source: 'reconciliation',
            deletedProjectId: 'project-2',
          }),
        }),
      );
      expect(notificationEventsService.record).toHaveBeenCalledTimes(1);
    });

    it('fans out a product event per distinct owner when multiple projects share a deleted repo', async () => {
      const reconcileGithubService = {
        ...makeGithubService(),
        getEnforcedOrg: jest.fn().mockReturnValue('Alpha-Explora'),
        repoExists: jest.fn().mockResolvedValue(false),
      } as unknown as GithubService;
      const projectsRepository = {
        listAllRepoFullNames: jest.fn().mockResolvedValue([
          {
            id: 'project-1',
            repo_full_name: 'Alpha-Explora/shared-gone-api',
            user_id: 'user-1',
          },
        ]),
        deleteByRepoFullName: jest.fn().mockResolvedValue([
          { id: 'project-1', user_id: 'user-1' },
          { id: 'project-9', user_id: 'user-9' },
        ]),
      };
      const auditEventsService = { recordProjectEvent: jest.fn() };
      const notificationEventsService = { record: jest.fn() };
      const reconcileService = makeProjectsService(
        makeCatalogService(),
        reconcileGithubService,
        projectsRepository,
        makeCiService(),
        projectDeploymentProvisioningService,
        undefined,
        undefined,
        undefined,
        undefined,
        undefined,
        undefined,
        undefined,
        undefined,
        undefined,
        auditEventsService,
        undefined,
        notificationEventsService,
      );

      await expect(reconcileService.reconcileDeletedRepos()).resolves.toEqual({
        total: 1,
        checked: 1,
        deleted: 2,
        skipped: 0,
        outOfScope: 0,
      });
      expect(auditEventsService.recordProjectEvent).toHaveBeenCalledWith(
        expect.objectContaining({ actorUserId: 'user-1', projectId: null }),
      );
      expect(auditEventsService.recordProjectEvent).toHaveBeenCalledWith(
        expect.objectContaining({ actorUserId: 'user-9', projectId: null }),
      );
      expect(notificationEventsService.record).toHaveBeenCalledTimes(2);
    });

    it('never checks or deletes a project whose repo is outside the enforced org', async () => {
      // Safety guard: this job authenticates with a single org-level
      // installation token, which returns 404 both for "deleted" and for
      // "not accessible to this token". A repo outside the enforced org
      // (e.g. one connected via the "import an existing repo" flow, which
      // can point at any owner) must never be passed to repoExists() at
      // all — otherwise a perfectly healthy external repo would look
      // "confirmed gone" and get wrongly deleted.
      const repoExistsSpy = jest.fn().mockResolvedValue(false);
      const reconcileGithubService = {
        ...makeGithubService(),
        getEnforcedOrg: jest.fn().mockReturnValue('Alpha-Explora'),
        repoExists: repoExistsSpy,
      } as unknown as GithubService;
      const projectsRepository = {
        listAllRepoFullNames: jest.fn().mockResolvedValue([
          {
            id: 'project-1',
            repo_full_name: 'some-other-owner/external-api',
            user_id: 'user-1',
          },
          {
            id: 'project-2',
            repo_full_name: 'alpha-explora/in-scope-api',
            user_id: 'user-2',
          },
        ]),
        deleteByRepoFullName: jest
          .fn()
          .mockResolvedValue([{ id: 'project-2', user_id: 'user-2' }]),
      };
      const reconcileService = makeProjectsService(
        makeCatalogService(),
        reconcileGithubService,
        projectsRepository,
        makeCiService(),
        projectDeploymentProvisioningService,
      );

      await expect(reconcileService.reconcileDeletedRepos()).resolves.toEqual({
        total: 2,
        checked: 1,
        deleted: 1,
        skipped: 0,
        outOfScope: 1,
      });

      expect(repoExistsSpy).toHaveBeenCalledTimes(1);
      expect(repoExistsSpy).toHaveBeenCalledWith(
        'installation-token',
        // Org match is case-insensitive.
        'alpha-explora/in-scope-api',
      );
      expect(projectsRepository.deleteByRepoFullName).not.toHaveBeenCalledWith(
        'some-other-owner/external-api',
      );
    });
  });

  it('builds workflow YAML with generated defaults and enhancement flags', async () => {
    const workflowService = service as unknown as {
      buildWorkflowYaml: (
        templateId: string,
        serviceName: string,
        servicePath?: string,
        nodeVersion?: string,
        coverageThreshold?: number,
        customOutputFileName?: string,
        enhancements?: Array<
          | 'strictProductionApproval'
          | 'enableUatApproval'
          | 'disablePlaywright'
          | 'disableK6'
        >,
      ) => Promise<{ generatedYaml: string; outputFileName: string }>;
    };

    mockedReadFile.mockResolvedValueOnce(`
name: CI
on:
  workflow_dispatch:
    inputs:
      service_name:
        type: string
jobs:
  pipeline:
    with: {}
`);

    const result = await workflowService.buildWorkflowYaml(
      'be-nestjs',
      'Orders API',
      'apps/api',
      '24',
      90,
      undefined,
      [
        'strictProductionApproval',
        'enableUatApproval',
        'disablePlaywright',
        'disableK6',
      ],
    );

    expect(result.outputFileName).toBe('orders-api-be-nestjs.yml');
    expect(result.generatedYaml).toContain('Orders API - Backend API');
    expect(result.generatedYaml).toContain('default: apps/api');
    expect(result.generatedYaml).toContain("default: '24'");
    expect(result.generatedYaml).toContain('default: 90');
    expect(result.generatedYaml).toContain('run-playwright: false');
    expect(result.generatedYaml).toContain('run-k6: false');
    expect(result.generatedYaml).toContain('require-uat-approval: true');
    expect(result.generatedYaml).toContain('require-production-approval: true');
  });

  it('throws when workflow YAML template cannot be parsed as an object', async () => {
    const workflowService = service as unknown as {
      buildWorkflowYaml: (
        templateId: string,
        serviceName: string,
      ) => Promise<{ generatedYaml: string; outputFileName: string }>;
    };
    mockedReadFile.mockResolvedValueOnce('- invalid');

    await expect(
      workflowService.buildWorkflowYaml('be-nestjs', 'Orders API'),
    ).rejects.toThrow('Workflow template could not be parsed');
  });
});
