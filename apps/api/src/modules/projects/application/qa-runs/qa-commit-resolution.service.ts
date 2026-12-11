import { Inject, Injectable, Logger } from '@nestjs/common';

import {
  DEPLOYMENT_HISTORY_QUERY,
  type DeploymentHistoryQuery,
  type DeploymentProjectReference,
} from '#kernel/ports/deployment-runtime.port';
import {
  GITHUB_PROJECT_PORT,
  type GithubAccessPort,
  type GithubBranchesPort,
  type GithubRepositoriesPort,
} from '#kernel/ports/github.port';
import {
  PLATFORM_ADMIN_PORT,
  type PlatformAdminPort,
} from '#kernel/ports/platform-admin.port';
import type { QaCommitSource } from './qa-runs.contracts';

export interface QaResolvedCommit {
  commitSha: string;
  commitSource: QaCommitSource;
}

@Injectable()
export class QaCommitResolutionService {
  private readonly logger = new Logger(QaCommitResolutionService.name);

  constructor(
    @Inject(DEPLOYMENT_HISTORY_QUERY)
    private readonly deploymentHistory: DeploymentHistoryQuery,
    @Inject(GITHUB_PROJECT_PORT)
    private readonly githubService: GithubRepositoriesPort &
      GithubAccessPort &
      GithubBranchesPort,
    @Inject(PLATFORM_ADMIN_PORT)
    private readonly platformAdmin: PlatformAdminPort,
  ) {}

  async resolveCommitAuthorUserId(
    repoFullName: string,
    readAsUserId: string,
    sha: string,
    oauthToken: string | null,
  ): Promise<string | null> {
    try {
      const token = await this.resolveReadToken(
        repoFullName,
        readAsUserId,
        oauthToken,
      );
      if (!token) {
        return null;
      }
      const commit = await this.githubService.getCommitAuthor(
        token,
        repoFullName,
        sha,
      );
      if (!commit || commit.isMergeCommit || !commit.login) {
        return null;
      }
      return await this.platformAdmin.findUserIdByGithubLogin(commit.login);
    } catch (error) {
      this.logger.debug(
        `Could not resolve the author of ${repoFullName}@${sha}: ${(error as Error).message}`,
      );
      return null;
    }
  }

  async resolve(
    project: DeploymentProjectReference,
    branch: string,
    oauthToken: string | null,
  ): Promise<QaResolvedCommit | null> {
    const fromDeployment = await this.resolveFromDeployment(project, branch);
    if (fromDeployment) {
      return fromDeployment;
    }

    return this.resolveFromBranchHead(project, branch, oauthToken);
  }

  private async resolveFromDeployment(
    project: DeploymentProjectReference,
    branch: string,
  ): Promise<QaResolvedCommit | null> {
    const history = await this.deploymentHistory.listDeployments(project);
    let newest: (typeof history.deployments)[number] | null = null;
    for (const deployment of history.deployments) {
      if (
        deployment.branch !== branch ||
        deployment.status !== 'ready' ||
        !deployment.commitSha
      ) {
        continue;
      }
      if (
        !newest ||
        Date.parse(deployment.createdAt) > Date.parse(newest.createdAt)
      ) {
        newest = deployment;
      }
    }

    return newest?.commitSha
      ? { commitSha: newest.commitSha, commitSource: 'deployment' }
      : null;
  }

  private async resolveFromBranchHead(
    project: DeploymentProjectReference,
    branch: string,
    oauthToken: string | null,
  ): Promise<QaResolvedCommit | null> {
    const token = await this.resolveReadToken(
      project.repoFullName,
      project.userId,
      oauthToken,
    );
    if (!token) {
      return null;
    }

    const branches = await this.githubService.listBranches(
      token,
      project.repoFullName,
    );
    const head = branches.find((candidate) => candidate.name === branch);
    return head
      ? { commitSha: head.commitSha, commitSource: 'branch_head' }
      : null;
  }

  private async resolveReadToken(
    repoFullName: string,
    userId: string,
    oauthToken: string | null,
  ): Promise<string | null> {
    const enforcedToken = await this.enforcedOrgToken(repoFullName);
    if (enforcedToken) {
      return enforcedToken;
    }

    const installationToken =
      await this.githubService.getInstallationAccessTokenForUserRepo(
        userId,
        repoFullName,
      );
    if (installationToken) {
      return installationToken;
    }

    return oauthToken;
  }

  private async enforcedOrgToken(repoFullName: string): Promise<string | null> {
    const enforcedOrg = this.githubService.getEnforcedOrg();
    if (!enforcedOrg) {
      return null;
    }

    const owner = repoFullName.split('/')[0];
    if (owner?.toLowerCase() !== enforcedOrg.toLowerCase()) {
      return null;
    }

    try {
      const context =
        await this.githubService.getOrganizationProvisioningContextByLogin(
          enforcedOrg,
        );
      return context.accessToken;
    } catch (error) {
      this.logger.warn(
        `Could not resolve the ${enforcedOrg} installation for ${repoFullName}: ${(error as Error).message}`,
      );
      return null;
    }
  }
}
