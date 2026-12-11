import { Logger, UnprocessableEntityException } from '@nestjs/common';

import { ALPHACI_API_URL, ALPHACI_REPORT_URL } from '../workflows/index';
import { resolveDeploymentWorkflowTargets } from '../workflows/deployment-workflow-targets';
import { workflowFileMetadata } from '../dashboard/project-overview.view';
import {
  extractDeploymentProvider,
  resolveSingleRepoDeploymentSlots,
  withDefaultCreateDeploymentProvisioning,
  withRepoShapeRootDirectory,
} from '../../domain/deployment-provisioning.policy';
import { normalizeRepoShape } from '../../domain/repo-shape';
import type { CreateProjectDto } from '../../api/dto/create-project.dto';
import type { SetupProjectDto } from '../../api/dto/setup-project.dto';
import type {
  CreateProjectResponse,
  SetupProjectResponse,
} from './projects.service.types';
import type { ProvisionedProjectRow } from '../../infrastructure/projects.repository';
import {
  newChainLinkOptions,
  type ProjectProvisioningSupport,
} from './project-provisioning.support';
import {
  BRANCHES_CREATED_ON_PROVISION,
  PROVISIONED_BRANCHES,
} from '#kernel/config/pipeline-branches';
import { withReleaseSigningWarning } from './release-signing.provisioning';
import {
  completeEnvironmentPipeline,
  placeholderWorkflowEnvironments,
} from './environment-project.pipeline';

export class SingleRepositoryProjectProvisioner {
  private readonly logger = new Logger(SingleRepositoryProjectProvisioner.name);

  constructor(private readonly support: ProjectProvisioningSupport) {}

  async createStandaloneProject(
    userId: string,
    userLogin: string,
    repositoryCreationToken: string,
    provisioningToken: string,
    provisioningOwnerLogin: string | undefined,
    dto: CreateProjectDto,
  ): Promise<CreateProjectResponse> {
    const repoShape = normalizeRepoShape(dto.repoShape);
    const templateId = this.support.resolveTemplateId(
      dto.projectTypeId,
      dto.workflowRecipeId,
    );
    const effectiveDeploymentProvisioning = withRepoShapeRootDirectory(
      withDefaultCreateDeploymentProvisioning({
        request: dto.deploymentProvisioning,
        projectTypeId: dto.projectTypeId,
        serviceName: dto.serviceName,
        repoName: dto.repoName,
        servicePath: dto.servicePath,
        deploymentProvisioningDefaults:
          this.support.deploymentProvisioningDefaults,
      }),
      dto.repoShape,
    );

    const { workflowFiles, outputFileName } =
      await this.support.buildWorkflowBundle({
        templateId,
        serviceName: dto.serviceName,
        servicePath: dto.servicePath,
        nodeVersion: dto.nodeVersion,
        coverageThreshold: dto.coverageThreshold,
        customOutputFileName: dto.outputFileName,
        hasTestsDirectory: repoShape === 'standalone',
        hasApiTestCollection: repoShape === 'standalone',
        deploymentProvider: extractDeploymentProvider(
          effectiveDeploymentProvisioning,
          'backend',
        ),
        deploymentTargets: resolveDeploymentWorkflowTargets(
          effectiveDeploymentProvisioning,
          ['standalone', 'backend', 'frontend'],
          dto.servicePath,
          this.support.workflowFragmentRegistry,
        ),
        ...placeholderWorkflowEnvironments(dto.environments),
      });

    const { repoUrl, ownerLogin, repoName } =
      await this.support.githubService.createRepo(
        repositoryCreationToken,
        {
          repoName: dto.repoName,
          private: dto.visibility === 'private',
        },
        provisioningOwnerLogin,
      );

    const repoFullName = `${ownerLogin}/${repoName}`;
    const workflowPath =
      workflowFiles[0]?.path ?? `.github/workflows/${outputFileName}`;

    let row: ProvisionedProjectRow | undefined;
    let provisioningComplete = false;
    try {
      await this.support.pushStarterFiles(
        provisioningToken,
        ownerLogin,
        repoName,
        {
          projectName: dto.serviceName,
          stack: dto.projectTypeId,
          repoShape,
          ...(dto.tests?.['docker'] !== undefined && {
            includeDocker: dto.tests['docker'],
          }),
        },
      );

      ({ row } = await this.support.createProjectRow(
        {
          userId,
          workspaceId:
            await this.support.workspaceGate.resolveWorkspaceIdForCreate(
              userId,
              dto.workspaceId,
              dto.deliveryProjectId,
              { requireFeatures: false },
            ),
          repoFullName,
          templateId,
          serviceName: dto.serviceName,
          workflowPath,
          status: 'provisioned',
          repoUrl,
          visibility: dto.visibility,
          repoShape,
          projectTypeId: dto.projectTypeId,
          workflowRecipeId: dto.workflowRecipeId ?? null,
          ...(dto.environments ? { environments: dto.environments } : {}),
          projectOptions: {
            ...this.support.repositoryOwnershipMetadata(dto, ownerLogin),
            ...(dto.tests ? { tests: dto.tests } : {}),
            workflowFiles: workflowFileMetadata(workflowFiles),
          },
        },
        { ...newChainLinkOptions(dto), accessGrant: 'new-repository' },
      ));

      const ciToken = await this.support.ciService.issueProjectToken(row.id);
      await this.support.githubService.setActionsSecretStrict(
        provisioningToken,
        ownerLogin,
        repoName,
        'ALPHACI_TOKEN',
        ciToken.token,
      );
      await this.support.githubService.setActionsSecretStrict(
        provisioningToken,
        ownerLogin,
        repoName,
        'ALPHACI_REPORT_URL',
        ALPHACI_REPORT_URL,
      );
      await this.support.githubService.setActionsSecretStrict(
        provisioningToken,
        ownerLogin,
        repoName,
        'ALPHACI_API_URL',
        ALPHACI_API_URL,
      );
      await this.support.sonar.installSecrets(
        provisioningToken,
        ownerLogin,
        repoName,
      );
      if (dto.environments) {
        return await this.completeEnvironmentProject({
          userId,
          dto,
          row,
          templateId,
          repoShape,
          provisioningToken,
          ownerLogin,
          repoName,
          repoUrl,
          repoFullName,
          workflowPath,
          deploymentProvisioning: effectiveDeploymentProvisioning,
          markComplete: () => {
            provisioningComplete = true;
          },
        });
      }

      const { commitSha, commitUrl } = await this.support.pushWorkflowFiles(
        provisioningToken,
        ownerLogin,
        repoName,
        workflowFiles,
      );
      await this.support.projectsRepository.updateStatus(
        row.id,
        'provisioned',
        commitSha,
        commitUrl,
      );

      for (const branch of BRANCHES_CREATED_ON_PROVISION) {
        await this.support.githubService.createBranch(
          provisioningToken,
          ownerLogin,
          repoName,
          branch,
          'main',
        );
      }

      await this.support.protectPipelineBranches({
        token: provisioningToken,
        owner: ownerLogin,
        repo: repoName,
        userId,
        projectId: row.id,
        workspaceId: row.workspace_id ?? null,
      });

      provisioningComplete = true;

      const deploymentProvisioning =
        await this.support.provisionDeploymentTargets({
          projectId: row.id,
          userId,
          repoFullName,
          githubAccessToken: provisioningToken,
          request: effectiveDeploymentProvisioning,
          slots: resolveSingleRepoDeploymentSlots(
            effectiveDeploymentProvisioning,
          ),
        });

      await this.support.notifyProjectCreated({
        workspaceId: row.workspace_id ?? null,
        creatorUserId: userId,
        creatorLogin: userLogin,
        projectId: row.id,
        repoFullName,
        metadata: { repoShape, projectTypeId: dto.projectTypeId },
      });

      return {
        id: row.id,
        repoFullName,
        repoUrl,
        status: 'provisioned',
        branchesCreated: [...PROVISIONED_BRANCHES],
        workflowPath,
        workflowFiles: workflowFileMetadata(workflowFiles),
        githubCommitSha: commitSha,
        githubCommitUrl: commitUrl,
        projectTypeId: dto.projectTypeId,
        workflowRecipeId: dto.workflowRecipeId ?? '',
        deploymentProvisioning,
      };
    } catch (error) {
      if (!provisioningComplete) {
        await this.support.compensateFailedProvision(
          provisioningToken,
          ownerLogin,
          repoName,
          row?.id,
          userId,
        );
      }
      throw error;
    }
  }
  private async completeEnvironmentProject(input: {
    userId: string;
    dto: CreateProjectDto;
    row: ProvisionedProjectRow;
    templateId: string;
    repoShape: string;
    provisioningToken: string;
    ownerLogin: string;
    repoName: string;
    repoUrl: string;
    repoFullName: string;
    workflowPath: string;
    deploymentProvisioning: CreateProjectDto['deploymentProvisioning'];
    markComplete: () => void;
  }): Promise<CreateProjectResponse> {
    const { dto, row } = input;
    const pipeline = await completeEnvironmentPipeline(this.support, {
      userId: input.userId,
      row,
      provisioningToken: input.provisioningToken,
      ownerLogin: input.ownerLogin,
      repoName: input.repoName,
      repoFullName: input.repoFullName,
      deploymentProvisioning: input.deploymentProvisioning,
      slots: resolveSingleRepoDeploymentSlots(input.deploymentProvisioning),
      workflow: {
        templateId: input.templateId,
        serviceName: dto.serviceName,
        servicePath: dto.servicePath,
        nodeVersion: dto.nodeVersion,
        coverageThreshold: dto.coverageThreshold,
        customOutputFileName: dto.outputFileName,
        hasTestsDirectory: input.repoShape === 'standalone',
        hasApiTestCollection: input.repoShape === 'standalone',
      },
    });

    input.markComplete();

    await this.support.recordProductEvent({
      userId: input.userId,
      projectId: row.id,
      eventCode: 'project_created',
      title: 'Project created',
      body: `${input.repoFullName} is now tracked by ALPHACI.`,
      metadata: {
        repoFullName: input.repoFullName,
        repoShape: input.repoShape,
        projectTypeId: dto.projectTypeId,
        environments: pipeline.environments.map(({ slug }) => slug),
      },
    });

    return withReleaseSigningWarning(
      {
        id: row.id,
        repoFullName: input.repoFullName,
        repoUrl: input.repoUrl,
        status: 'provisioned',
        branchesCreated: [...new Set(['main', ...pipeline.branches])],
        workflowPath: input.workflowPath,
        workflowFiles: workflowFileMetadata(pipeline.workflowFiles),
        githubCommitSha: pipeline.commit?.commitSha ?? '',
        githubCommitUrl: pipeline.commit?.commitUrl ?? null,
        projectTypeId: dto.projectTypeId,
        workflowRecipeId: dto.workflowRecipeId ?? '',
        deploymentProvisioning: pipeline.deploymentProvisioning,
      },
      pipeline.releaseSigningWarning,
    );
  }

  async setupProject(
    userId: string,
    oauthAccessToken: string | null | undefined,
    dto: SetupProjectDto,
  ): Promise<SetupProjectResponse> {
    await this.support.workspaceGate.resolveWorkspaceIdForCreate(
      userId,
      dto.workspaceId,
      dto.deliveryProjectId,
    );

    const { workflowFiles, outputFileName } =
      await this.support.buildWorkflowBundle({
        templateId: dto.templateId,
        serviceName: dto.serviceName,
        servicePath: dto.servicePath,
        nodeVersion: dto.nodeVersion,
        coverageThreshold: dto.coverageThreshold,
        customOutputFileName: dto.outputFileName,
        enhancements: dto.enhancements,
        deploymentProvider: extractDeploymentProvider(
          dto.deploymentProvisioning,
          'backend',
        ),
        deploymentTargets: resolveDeploymentWorkflowTargets(
          dto.deploymentProvisioning,
          ['standalone', 'backend', 'frontend'],
          dto.servicePath,
          this.support.workflowFragmentRegistry,
        ),
      });

    const [owner, repo] = this.support.parseRepoFullName(dto.repoFullName);

    const enforcedOrg = this.support.githubService.getEnforcedOrg();
    if (enforcedOrg && owner.toLowerCase() !== enforcedOrg.toLowerCase()) {
      throw new UnprocessableEntityException(
        `repoFullName must belong to the ${enforcedOrg} organization. '${owner}' is not allowed for new Setup-flow attachments.`,
      );
    }

    const accessToken = await this.support.tokens.resolveSetupProvisioningToken(
      userId,
      oauthAccessToken,
      dto.repoFullName,
    );

    const targetBranch = await this.support.setupBranch.resolveSetupBranch(
      accessToken,
      owner,
      repo,
    );

    const workflowPath =
      workflowFiles[0]?.path ?? `.github/workflows/${outputFileName}`;

    const { row } = await this.support.createProjectRow(
      {
        userId,
        workspaceId:
          await this.support.workspaceGate.resolveWorkspaceIdForCreate(
            userId,
            dto.workspaceId,
            dto.deliveryProjectId,
            { requireFeatures: false },
          ),
        repoFullName: dto.repoFullName,
        templateId: dto.templateId,
        serviceName: dto.serviceName,
        workflowPath,
        status: 'provisioned',
        projectOptions: {
          workflowFiles: workflowFileMetadata(workflowFiles),
        },
      },
      newChainLinkOptions(dto),
    );

    let commitSha: string;
    let commitUrl: string | null;
    try {
      const ciToken = await this.support.ciService.issueProjectToken(row.id);
      await this.support.githubService.setActionsSecretStrict(
        accessToken,
        owner,
        repo,
        'ALPHACI_TOKEN',
        ciToken.token,
      );
      await this.support.githubService.setActionsSecretStrict(
        accessToken,
        owner,
        repo,
        'ALPHACI_REPORT_URL',
        ALPHACI_REPORT_URL,
      );
      await this.support.githubService.setActionsSecretStrict(
        accessToken,
        owner,
        repo,
        'ALPHACI_API_URL',
        ALPHACI_API_URL,
      );
      await this.support.sonar.installSecrets(accessToken, owner, repo, true);

      ({ commitSha, commitUrl } = await this.support.pushWorkflowFiles(
        accessToken,
        owner,
        repo,
        workflowFiles,
        targetBranch,
      ));

      await this.support.setupBranch.ensureUatBranch(
        accessToken,
        owner,
        repo,
        targetBranch,
      );
      await this.support.projectsRepository.updateStatus(
        row.id,
        'provisioned',
        commitSha,
        commitUrl,
      );
    } catch (error) {
      try {
        await this.support.projectsRepository.deleteByIdAndUser(row.id, userId);
      } catch (cleanupError) {
        this.logger.warn(
          `setupProject: failed to delete project row ${row.id}: ${String(cleanupError)}`,
        );
      }
      await this.support.setupBranch.removeSetupSecrets(
        accessToken,
        owner,
        repo,
      );
      throw error;
    }

    await this.support.protectPipelineBranches({
      token: accessToken,
      owner,
      repo,
      userId,
      projectId: row.id,
      workspaceId: row.workspace_id ?? null,
    });

    const deploymentProvisioning =
      await this.support.provisionDeploymentTargets({
        projectId: row.id,
        userId,
        repoFullName: dto.repoFullName,
        githubAccessToken: accessToken,
        request: dto.deploymentProvisioning,
        slots: resolveSingleRepoDeploymentSlots(dto.deploymentProvisioning),
      });

    const creatorLogin = await this.resolveCreatorLogin(userId);
    await this.support.notifyProjectCreated({
      workspaceId: row.workspace_id ?? null,
      creatorUserId: userId,
      creatorLogin,
      projectId: row.id,
      repoFullName: dto.repoFullName,
      metadata: { repoShape: 'existing', templateId: dto.templateId },
    });

    return {
      id: row.id,
      repoFullName: dto.repoFullName,
      status: 'provisioned',
      workflowPath,
      workflowFiles: workflowFileMetadata(workflowFiles),
      githubCommitSha: commitSha,
      githubCommitUrl: commitUrl,
      deploymentProvisioning,
    };
  }

  private async resolveCreatorLogin(userId: string): Promise<string> {
    try {
      return (
        (await this.support.projectsRepository.findUserLogin(userId)) ??
        'a teammate'
      );
    } catch (error) {
      this.logger.warn(
        `Could not read the creator login for ${userId}: ${String(error)}`,
      );
      return 'a teammate';
    }
  }
}
