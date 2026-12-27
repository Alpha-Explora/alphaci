import { Body, Controller, Get, Post, Req, UseGuards } from '@nestjs/common';
import type { Request } from 'express';

import type {
  GithubAppInstallUrlResponse,
  GithubInstallationAccountsResponse,
  LinkedGitHubReposResponse,
  LinkGithubInstallationResponse,
} from '@alphaci/api-contracts';

import { SessionAuthGuard } from '#kernel/auth/session-auth.guard';
import { LinkInstallationDto } from './dto/link-installation.dto';
import { GithubService } from '../infrastructure/github.service';

@Controller('github')
@UseGuards(SessionAuthGuard)
export class GithubController {
  constructor(private readonly githubService: GithubService) {}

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
}
