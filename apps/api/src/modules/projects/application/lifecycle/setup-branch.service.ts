import { Inject, Injectable, Logger } from '@nestjs/common';

import {
  GITHUB_PROJECT_PORT,
  type GithubRepositoriesPort,
  type GithubBranchesPort,
  type GithubActionsPort,
} from '#kernel/ports/github.port';

@Injectable()
export class SetupBranchService {
  private readonly logger = new Logger(SetupBranchService.name);

  constructor(
    @Inject(GITHUB_PROJECT_PORT)
    private readonly githubService: GithubRepositoriesPort &
      GithubBranchesPort &
      GithubActionsPort,
  ) {}
  async resolveSetupBranch(
    accessToken: string,
    owner: string,
    repo: string,
  ): Promise<string> {
    try {
      const repository = await this.githubService.getRepo(
        accessToken,
        owner,
        repo,
      );
      const branch = repository.defaultBranch?.trim();
      if (branch) return branch;
    } catch (error) {
      this.logger.warn(
        `setupProject: could not read the default branch for ${owner}/${repo}, assuming 'main': ${String(error)}`,
      );
    }
    return 'main';
  }

  async ensureUatBranch(
    accessToken: string,
    owner: string,
    repo: string,
    fromBranch: string,
  ): Promise<void> {
    try {
      if (
        await this.githubService.branchExists(accessToken, owner, repo, 'uat')
      ) {
        return;
      }
      await this.githubService.createBranch(
        accessToken,
        owner,
        repo,
        'uat',
        fromBranch,
      );
      this.logger.log(
        `setupProject: created uat from ${fromBranch} on ${owner}/${repo}`,
      );
    } catch (error) {
      this.logger.warn(
        `setupProject: could not create uat on ${owner}/${repo}; the staging half of the pipeline will not run until it exists: ${String(error)}`,
      );
    }
  }

  async removeSetupSecrets(
    accessToken: string,
    owner: string,
    repo: string,
  ): Promise<void> {
    for (const name of [
      'ALPHACI_TOKEN',
      'ALPHACI_REPORT_URL',
      'ALPHACI_API_URL',
    ]) {
      try {
        await this.githubService.deleteActionsSecret(
          accessToken,
          owner,
          repo,
          name,
        );
      } catch (error) {
        this.logger.warn(
          `setupProject: could not remove ${name} from ${owner}/${repo} after a failed setup: ${String(error)}`,
        );
      }
    }
  }
}
