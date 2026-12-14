import {
  Body,
  Controller,
  Get,
  Inject,
  Logger,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import type { Request } from 'express';

import type {
  CreateGithubRepoResponse,
  GithubAppInstallUrlResponse,
  GithubInstallationAccountsResponse,
  GitHubReposResponse,
  LinkedGitHubReposResponse,
  LinkGithubInstallationResponse,
} from '@alphaci/api-contracts';
import { badRequest } from '#kernel/http/coded-errors';

import { SessionAuthGuard } from '#kernel/auth/session-auth.guard';
import {
  APP_ROLE_LOOKUP,
  type AppRoleLookup,
} from '#kernel/ports/app-role.port';
import {
  projectRequired,
  repositoryCreateForbidden,
} from '#kernel/rules/persona-access.errors';
import {
  canCreateRepository,
  repositoryCreateRequiresProject,
} from '#kernel/rules/persona-access.rules';
import { CreateRepoDto } from './dto/create-repo.dto.js';
import { LinkInstallationDto } from './dto/link-installation.dto';
import { GithubService } from '../infrastructure/github.service';
import {
  BRANCHES_CREATED_ON_PROVISION,
  DEFAULT_BRANCH,
  PROTECTED_BRANCHES,
} from '#kernel/config/pipeline-branches';
import { ENV_GUARD_CHECK_CONTEXT } from '#kernel/ports/workflow-generation.port';

@Controller('github')
@UseGuards(SessionAuthGuard)
export class GithubController {
  private readonly logger = new Logger(GithubController.name);

  constructor(
    private readonly githubService: GithubService,
    @Inject(APP_ROLE_LOOKUP)
    private readonly appRoleLookup: AppRoleLookup,
  ) {}

  @Get('app/install-url')
  getAppInstallUrl(): GithubAppInstallUrlResponse {
    return {
      installUrl: this.githubService.getAppInstallUrl(),
      appSlug: this.githubService.getAppSlug(),
    };
  }

  @Post('installations')
  async linkInstallation(
    @Req() req: Request,
    @Body() body: LinkInstallationDto,
  ): Promise<LinkGithubInstallationResponse> {
    const userId = req.session.user!.id;
    return this.githubService.linkInstallationForUser(
      userId,
      body.installationId,
      req.session.githubAccessToken,
    );
  }

  @Get('installations/repos')
  async listLinkedRepos(
    @Req() req: Request,
  ): Promise<LinkedGitHubReposResponse> {
    const userId = req.session.user!.id;
    const repos = await this.githubService.listLinkedRepos(userId);
    return { repos };
  }

  @Get('installations/accounts')
  async listInstallationAccounts(
    @Req() req: Request,
  ): Promise<GithubInstallationAccountsResponse> {
    const userId = req.session.user!.id;
    const installations =
      await this.githubService.listInstallationAccounts(userId);
    const accounts = installations.map((inst) => ({
      installationId: inst.installationId,
      accountLogin: inst.accountLogin,
      accountId: inst.accountId,
      accountType: inst.accountType,
      repositorySelection: inst.repositorySelection,
    }));
    return { accounts };
  }

  @Get('token-scopes')
  async tokenScopes(@Req() req: Request) {
    const accessToken = req.session.githubAccessToken;
    if (!accessToken) {
      return { hasToken: false, scopes: null };
    }

    const res = await fetch('https://api.github.com/user', {
      headers: {
        Authorization: `Bearer ${accessToken}`,
        Accept: 'application/vnd.github+json',
        'User-Agent': 'cicd-workflow-product',
      },
    });

    const scopes =
      res.headers.get('x-oauth-scopes') ?? res.headers.get('X-OAuth-Scopes');
    return {
      hasToken: true,
      scopes: scopes ? scopes.split(',').map((s) => s.trim()) : [],
      status: res.status,
      hasRepoScope: scopes
        ? scopes
            .split(',')
            .map((s) => s.trim())
            .some((s) => s === 'repo')
        : false,
    };
  }

  @Get('repos')
  async repos(@Req() req: Request): Promise<GitHubReposResponse> {
    const accessToken = req.session.githubAccessToken;
    if (!accessToken) {
      return { repos: [] };
    }

    const repos = await this.githubService.listRepos(accessToken);
    return { repos };
  }

  @Post('repos')
  async createRepo(
    @Req() req: Request,
    @Body() body: CreateRepoDto,
  ): Promise<CreateGithubRepoResponse> {
    const role =
      (await this.appRoleLookup.findAppRole(req.session.user!.id)) ?? 'qa';
    if (!canCreateRepository(role)) {
      throw repositoryCreateForbidden();
    }
    if (repositoryCreateRequiresProject(role)) {
      throw projectRequired();
    }

    const accessToken = req.session.githubAccessToken;
    if (!accessToken) {
      throw badRequest(
        'GITHUB_TOKEN_MISSING',
        'GitHub access token not found. Re-authenticate via GitHub OAuth.',
      );
    }

    const { repoUrl, cloneUrl, ownerLogin, repoName } =
      await this.githubService.createRepo(accessToken, body);

    const branchesCreated: string[] = [DEFAULT_BRANCH];
    for (const branch of BRANCHES_CREATED_ON_PROVISION) {
      await this.githubService.createBranch(
        accessToken,
        ownerLogin,
        repoName,
        branch,
        'main',
      );
      branchesCreated.push(branch);
    }

    for (const branch of PROTECTED_BRANCHES) {
      const outcome = await this.githubService.ensurePullRequestProtection(
        accessToken,
        ownerLogin,
        repoName,
        branch,
        { seedStatusChecks: [ENV_GUARD_CHECK_CONTEXT] },
      );
      if (outcome.status === 'failed') {
        this.logger.warn(
          `Branch protection on ${ownerLogin}/${repoName}:${branch} failed; continuing: ${outcome.error ?? 'unknown'}`,
        );
      }
    }

    return {
      repoUrl,
      cloneUrl,
      defaultBranch: 'main',
      branchesCreated,
    };
  }
}
