import { EventEmitter } from 'node:events';

import {
  Inject,
  Injectable,
  InternalServerErrorException,
  Logger,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

import type { AppConfig } from '#kernel/config/app.config';
import {
  APPROVED_GITHUB_ORGANIZATIONS,
  type ApprovedGithubOrganizationsPort,
} from '#kernel/ports/approved-github-organizations.port';
import {
  type GitHubCommitFilesInput,
  type GitHubCommitFilesResult,
  type GitHubRepoFilesResult,
  type GitHubRepoPathsResult,
  type GithubOrganizationPort,
  type GitHubCommitListQuery,
  type GitHubCommitPage,
  type GitHubPathCommits,
  type GithubBranchProtectionOutcome,
  type GithubPipelineOwnersTeamOutcome,
  type GithubRulesetOutcome,
  type GithubPullRequestProtectionOptions,
  type GitHubPullRequestHeadline,
  type GitHubPushCommits,
  type GitHubRepositoryEventsResult,
  type GithubProjectPort,
  type GithubRepositoryDeletedEvent,
  type GithubTeamMembershipChangedEvent,
} from '#kernel/ports/github.port';
export { GithubRepoDeleteError } from '#kernel/ports/github.port';
export type { GithubRepoDeleteErrorCode } from '#kernel/ports/github.port';
import { GithubActivityClient } from './github-activity.client';
import { GithubRepoFilesClient } from './github-repo-files.client';
import { ensurePullRequestProtection } from './github-branch-protection';
import { listPathCommits } from './github-path-commits';
import {
  ensurePipelineOwnersRuleset,
  ensurePipelineOwnersTeam,
  fastForwardBranch,
  isOrganizationAccount,
} from './github-pipeline-owners';
import { GithubHttp } from './github-http';
import { GithubInstallationLinker } from './github-installation-linker';
import {
  GithubInstallationsRepository,
  type GithubInstallation,
  type GithubInstallationRepo,
} from './github-installations.repository';
import {
  GithubWebhookProcessor,
  REPOSITORY_CHANGED_EVENT,
  REPOSITORY_DELETED_EVENT,
  TEAM_MEMBERSHIP_CHANGED_EVENT,
} from './github-webhook.processor';
import { GithubActionsConfigClient } from './github-actions-config.client';
import { GithubAppTokens, type GithubAppSettings } from './github-app-tokens';
import { GithubBranchesClient } from './github-branches.client';
import { GithubOrganizationClient } from './github-organization.client';
import { GithubPullRequestsClient } from './github-pull-requests.client';
import { GithubRepositoriesClient } from './github-repositories.client';
import { GithubReleasesClient } from './github-releases.client';
import { GithubWorkflowRunsClient } from './github-workflow-runs.client';

export {
  REPOSITORY_DELETED_EVENT,
  TEAM_MEMBERSHIP_CHANGED_EVENT,
  type RepositoryDeletedEvent,
  type TeamMembershipChangedEvent,
} from './github-webhook.processor';

export type { GitHubRepo } from '#kernel/ports/github.port';

@Injectable()
export class GithubService
  extends EventEmitter
  implements GithubProjectPort, GithubOrganizationPort
{
  private readonly logger = new Logger(GithubService.name);
  private readonly appId: string;
  private readonly appSlug: string;
  private readonly appPrivateKey: string;
  private readonly appWebhookSecret: string;
  private readonly http: GithubHttp;
  private readonly tokens: GithubAppTokens;
  private readonly organization: GithubOrganizationClient;
  private readonly repositories: GithubRepositoriesClient;
  private readonly branches: GithubBranchesClient;
  private readonly pullRequests: GithubPullRequestsClient;
  private readonly actionsConfig: GithubActionsConfigClient;
  private readonly workflowRuns: GithubWorkflowRunsClient;
  private readonly releases: GithubReleasesClient;
  private readonly activity: GithubActivityClient;
  private readonly repoFiles: GithubRepoFilesClient;
  private readonly installationLinker: GithubInstallationLinker;
  private readonly webhookProcessor: GithubWebhookProcessor;

  constructor(
    private readonly configService: ConfigService,
    private readonly githubInstallationsRepository: GithubInstallationsRepository,
    @Inject(APPROVED_GITHUB_ORGANIZATIONS)
    approvedOrganizations: ApprovedGithubOrganizationsPort,
  ) {
    super();
    const config = this.configService.get<AppConfig>('app');
    this.appId = config?.github.appId ?? '';
    this.appSlug = config?.github.appSlug?.trim() ?? '';
    this.appPrivateKey = config?.github.appPrivateKey ?? '';
    this.appWebhookSecret = config?.github.appWebhookSecret ?? '';

    const enforcedOrg = config?.github.enforcedOrg?.trim();
    this.logger.log(
      enforcedOrg
        ? `Repository creation is enforced to organization: ${enforcedOrg}`
        : 'GITHUB ENFORCED ORG RESOLVED EMPTY AT BOOT — repository creation will be refused. Check that this deploy includes the enforced-org config fallback.',
    );

    this.http = new GithubHttp(this.logger);
    const settings = () => this.appSettings();
    this.tokens = new GithubAppTokens(
      this.http,
      this.logger,
      this.githubInstallationsRepository,
      settings,
      (userId, installationId) => this.linkInstallation(userId, installationId),
      approvedOrganizations,
    );
    this.organization = new GithubOrganizationClient(
      this.http,
      this.logger,
      this.tokens,
      settings,
    );
    this.repositories = new GithubRepositoriesClient(
      this.http,
      this.logger,
      settings,
    );
    this.branches = new GithubBranchesClient(this.http);
    this.pullRequests = new GithubPullRequestsClient(this.http, this.logger);
    this.actionsConfig = new GithubActionsConfigClient(
      this.http,
      this.logger,
      this.tokens,
    );
    this.workflowRuns = new GithubWorkflowRunsClient(this.http, this.tokens);
    this.releases = new GithubReleasesClient(this.http);
    this.activity = new GithubActivityClient(this.http);
    this.repoFiles = new GithubRepoFilesClient(this.http);
    this.installationLinker = new GithubInstallationLinker({
      logger: this.logger,
      http: this.http,
      installations: this.githubInstallationsRepository,
      createAppJwt: () => this.createAppJwt(),
      createInstallationAccessToken: (id) =>
        this.createInstallationAccessToken(id),
    });

    this.webhookProcessor = new GithubWebhookProcessor({
      getWebhookSecret: () =>
        this.configService.get<AppConfig>('app')?.github.appWebhookSecret ??
        this.appWebhookSecret,
      installations: this.githubInstallationsRepository,
      tokens: {
        createInstallationAccessToken: (id) =>
          this.createInstallationAccessToken(id),
        fetchInstallationRepositories: (token) =>
          this.fetchInstallationRepositories(token),
      },
      emit: (event, payload) => this.emit(event, payload),
    });
  }

  getAppInstallUrl(): string {
    const appSlug = this.getAppSlug();
    if (!appSlug) {
      throw new InternalServerErrorException(
        'GitHub App installation is not configured. Set GITHUB_APP_SLUG and restart the service.',
      );
    }
    return `https://github.com/apps/${appSlug}/installations/new`;
  }

  getAppSlug(): string {
    return (
      this.configService.get<AppConfig>('app')?.github.appSlug?.trim() ??
      this.appSlug
    );
  }

  getEnforcedOrg(): string {
    return (
      this.configService.get<AppConfig>('app')?.github.enforcedOrg?.trim() ?? ''
    );
  }

  private appSettings(): GithubAppSettings {
    const github = this.configService.get<AppConfig>('app')?.github;
    return {
      appId: github?.appId ?? this.appId,
      appPrivateKey: github?.appPrivateKey ?? this.appPrivateKey,
      appSlug: this.getAppSlug(),
      enforcedOrg: this.getEnforcedOrg(),
    };
  }

  onRepositoryDeleted(
    listener: (event: GithubRepositoryDeletedEvent) => void,
  ): void {
    this.on(REPOSITORY_DELETED_EVENT, listener);
  }

  onRepositoryChanged(listener: () => void): void {
    this.on(REPOSITORY_CHANGED_EVENT, listener);
  }

  onTeamMembershipChanged(
    listener: (event: GithubTeamMembershipChangedEvent) => void,
  ): void {
    this.on(TEAM_MEMBERSHIP_CHANGED_EVENT, listener);
  }

  async linkInstallation(
    userId: string,
    installationId: number,
  ): Promise<{ reposLinked: number; repositorySelection: 'all' | 'selected' }> {
    return this.installationLinker.linkInstallation(userId, installationId);
  }

  async linkInstallationForUser(
    userId: string,
    installationId: number,
    githubAccessToken: string | null | undefined,
  ): Promise<{ reposLinked: number; repositorySelection: 'all' | 'selected' }> {
    await this.installationLinker.assertInstallationAccessibleToUser(
      installationId,
      githubAccessToken,
    );
    return this.installationLinker.linkInstallation(userId, installationId);
  }

  async listLinkedRepos(userId: string): Promise<GithubInstallationRepo[]> {
    try {
      return await this.githubInstallationsRepository.findReposByUserId(userId);
    } catch (error) {
      this.logger.warn(
        `Could not fetch linked repos for user ${userId}: ${(error as Error).message}`,
      );
      return [];
    }
  }

  async listInstallationAccounts(
    userId: string,
  ): Promise<GithubInstallation[]> {
    try {
      let installations =
        await this.githubInstallationsRepository.findByUserId(userId);
      const missingAccountType = installations.filter(
        (installation) => !installation.accountType,
      );
      if (missingAccountType.length > 0) {
        await Promise.all(
          missingAccountType.map((installation) =>
            this.linkInstallation(userId, installation.installationId),
          ),
        );
        installations =
          await this.githubInstallationsRepository.findByUserId(userId);
      }
      return installations;
    } catch (error) {
      this.logger.warn(
        `Could not fetch installations for user ${userId}: ${(error as Error).message}`,
      );
      return [];
    }
  }

  async handleWebhook(
    signature: string | undefined,
    eventName: string | undefined,
    deliveryId: string | undefined,
    rawBody: Buffer | undefined,
    payload: unknown,
  ): Promise<{ accepted: boolean; duplicate?: boolean }> {
    return this.webhookProcessor.handleWebhook(
      signature,
      eventName,
      deliveryId,
      rawBody,
      payload,
    );
  }

  async getInstallationOwnerLogin(userId: string): Promise<string | undefined> {
    const installations =
      await this.githubInstallationsRepository.findByUserId(userId);
    const installation =
      installations.find((item) => item.repositorySelection === 'all') ??
      installations[0];
    return installation?.accountLogin ?? undefined;
  }

  listPathCommits(
    accessToken: string,
    repoFullName: string,
    ref: string,
    dirPath: string,
    entryPaths: readonly string[],
  ): Promise<GitHubPathCommits> {
    return listPathCommits(
      this.http,
      accessToken,
      repoFullName,
      ref,
      dirPath,
      entryPaths,
    );
  }

  readRepoFiles(
    accessToken: string,
    repoFullName: string,
    ref: string,
    paths: readonly string[],
  ): Promise<GitHubRepoFilesResult> {
    return this.repoFiles.readRepoFiles(accessToken, repoFullName, ref, paths);
  }

  listRepoPaths(
    accessToken: string,
    repoFullName: string,
    ref: string,
  ): Promise<GitHubRepoPathsResult> {
    return this.repoFiles.listRepoPaths(accessToken, repoFullName, ref);
  }

  commitFilesToNewBranch(
    accessToken: string,
    repoFullName: string,
    input: GitHubCommitFilesInput,
  ): Promise<GitHubCommitFilesResult> {
    return this.repoFiles.commitFilesToNewBranch(
      accessToken,
      repoFullName,
      input,
    );
  }

  getBranchHeadSha(
    accessToken: string,
    repoFullName: string,
    branch: string,
  ): Promise<string | null> {
    return this.repoFiles.readBranchHead(accessToken, repoFullName, branch);
  }

  ensurePullRequestProtection(
    accessToken: string,
    owner: string,
    repo: string,
    branch: string,
    options?: GithubPullRequestProtectionOptions,
  ): Promise<GithubBranchProtectionOutcome> {
    return ensurePullRequestProtection(
      this.http,
      accessToken,
      owner,
      repo,
      branch,
      options,
    );
  }

  ensurePipelineOwnersTeam(
    accessToken: string,
    org: string,
    repo: string,
    memberLogins: readonly string[],
  ): Promise<GithubPipelineOwnersTeamOutcome> {
    return ensurePipelineOwnersTeam(
      this.http,
      accessToken,
      org,
      repo,
      memberLogins,
    );
  }

  ensurePipelineOwnersRuleset(
    accessToken: string,
    owner: string,
    repo: string,
    options: { branches: readonly string[]; bypassAppId: number | null },
  ): Promise<GithubRulesetOutcome> {
    return ensurePipelineOwnersRuleset(
      this.http,
      accessToken,
      owner,
      repo,
      options,
    );
  }

  fastForwardBranch(
    accessToken: string,
    owner: string,
    repo: string,
    branch: string,
    sha: string,
  ): Promise<boolean> {
    return fastForwardBranch(this.http, accessToken, owner, repo, branch, sha);
  }

  isOrganizationAccount(accessToken: string, login: string): Promise<boolean> {
    return isOrganizationAccount(this.http, accessToken, login);
  }

  listCommits(
    accessToken: string,
    repoFullName: string,
    query: GitHubCommitListQuery,
  ): Promise<GitHubCommitPage> {
    return this.activity.listCommits(accessToken, repoFullName, query);
  }

  listRepositoryEvents(
    accessToken: string,
    repoFullName: string,
    options?: { etag?: string | null },
  ): Promise<GitHubRepositoryEventsResult> {
    return this.activity.listRepositoryEvents(
      accessToken,
      repoFullName,
      options,
    );
  }

  compareCommits(
    accessToken: string,
    repoFullName: string,
    base: string,
    head: string,
    limit?: number,
  ): Promise<GitHubPushCommits | null> {
    return this.activity.compareCommits(
      accessToken,
      repoFullName,
      base,
      head,
      limit,
    );
  }

  getPullRequestHeadline(
    accessToken: string,
    repoFullName: string,
    pullNumber: number,
  ): Promise<GitHubPullRequestHeadline | null> {
    return this.activity.getPullRequestHeadline(
      accessToken,
      repoFullName,
      pullNumber,
    );
  }

  private fetchInstallationRepositories(
    accessToken: string,
  ): Promise<string[]> {
    return this.installationLinker.fetchInstallationRepositories(accessToken);
  }

  createAppJwt(
    ...args: Parameters<GithubAppTokens['createAppJwt']>
  ): ReturnType<GithubAppTokens['createAppJwt']> {
    return this.tokens.createAppJwt(...args);
  }

  createInstallationAccessToken(
    ...args: Parameters<GithubAppTokens['createInstallationAccessToken']>
  ): ReturnType<GithubAppTokens['createInstallationAccessToken']> {
    return this.tokens.createInstallationAccessToken(...args);
  }

  getInstallationAccessTokenForUser(
    ...args: Parameters<GithubAppTokens['getInstallationAccessTokenForUser']>
  ): ReturnType<GithubAppTokens['getInstallationAccessTokenForUser']> {
    return this.tokens.getInstallationAccessTokenForUser(...args);
  }

  getInstallationAccessTokenForUserRepo(
    ...args: Parameters<
      GithubAppTokens['getInstallationAccessTokenForUserRepo']
    >
  ): ReturnType<GithubAppTokens['getInstallationAccessTokenForUserRepo']> {
    return this.tokens.getInstallationAccessTokenForUserRepo(...args);
  }

  getOrganizationProvisioningContext(
    ...args: Parameters<GithubAppTokens['getOrganizationProvisioningContext']>
  ): ReturnType<GithubAppTokens['getOrganizationProvisioningContext']> {
    return this.tokens.getOrganizationProvisioningContext(...args);
  }

  getOrganizationProvisioningContextByLogin(
    ...args: Parameters<
      GithubAppTokens['getOrganizationProvisioningContextByLogin']
    >
  ): ReturnType<GithubAppTokens['getOrganizationProvisioningContextByLogin']> {
    return this.tokens.getOrganizationProvisioningContextByLogin(...args);
  }

  getRepoInstallationAccessToken(
    ...args: Parameters<GithubAppTokens['getRepoInstallationAccessToken']>
  ): ReturnType<GithubAppTokens['getRepoInstallationAccessToken']> {
    return this.tokens.getRepoInstallationAccessToken(...args);
  }

  readOrganizationMembers(
    ...args: Parameters<GithubOrganizationClient['readOrganizationMembers']>
  ): ReturnType<GithubOrganizationClient['readOrganizationMembers']> {
    return this.organization.readOrganizationMembers(...args);
  }

  getApprovedOrganizationToken(
    ...args: Parameters<GithubAppTokens['getApprovedOrganizationToken']>
  ): ReturnType<GithubAppTokens['getApprovedOrganizationToken']> {
    return this.tokens.getApprovedOrganizationToken(...args);
  }

  readOrganizationInstallation(
    ...args: Parameters<GithubAppTokens['readOrganizationInstallation']>
  ): ReturnType<GithubAppTokens['readOrganizationInstallation']> {
    return this.tokens.readOrganizationInstallation(...args);
  }

  getTeamMembership(
    ...args: Parameters<GithubOrganizationClient['getTeamMembership']>
  ): ReturnType<GithubOrganizationClient['getTeamMembership']> {
    return this.organization.getTeamMembership(...args);
  }

  listTeamMembers(
    ...args: Parameters<GithubOrganizationClient['listTeamMembers']>
  ): ReturnType<GithubOrganizationClient['listTeamMembers']> {
    return this.organization.listTeamMembers(...args);
  }

  listTeamMembersWithToken(
    ...args: Parameters<GithubOrganizationClient['listTeamMembersWithToken']>
  ): ReturnType<GithubOrganizationClient['listTeamMembersWithToken']> {
    return this.organization.listTeamMembersWithToken(...args);
  }

  readTeamRoster(
    ...args: Parameters<GithubOrganizationClient['readTeamRoster']>
  ): ReturnType<GithubOrganizationClient['readTeamRoster']> {
    return this.organization.readTeamRoster(...args);
  }

  listInstallationRepositories(
    ...args: Parameters<
      GithubRepositoriesClient['listInstallationRepositories']
    >
  ): ReturnType<GithubRepositoriesClient['listInstallationRepositories']> {
    return this.repositories.listInstallationRepositories(...args);
  }

  canUserReadRepo(
    ...args: Parameters<GithubRepositoriesClient['canUserReadRepo']>
  ): ReturnType<GithubRepositoriesClient['canUserReadRepo']> {
    return this.repositories.canUserReadRepo(...args);
  }

  getRepositoryState(
    ...args: Parameters<GithubRepositoriesClient['getRepositoryState']>
  ): ReturnType<GithubRepositoriesClient['getRepositoryState']> {
    return this.repositories.getRepositoryState(...args);
  }

  updateRepository(
    ...args: Parameters<GithubRepositoriesClient['updateRepository']>
  ): ReturnType<GithubRepositoriesClient['updateRepository']> {
    return this.repositories.updateRepository(...args);
  }

  repoExists(
    ...args: Parameters<GithubRepositoriesClient['repoExists']>
  ): ReturnType<GithubRepositoriesClient['repoExists']> {
    return this.repositories.repoExists(...args);
  }

  getRepo(
    ...args: Parameters<GithubRepositoriesClient['getRepo']>
  ): ReturnType<GithubRepositoriesClient['getRepo']> {
    return this.repositories.getRepo(...args);
  }

  createRepo(
    ...args: Parameters<GithubRepositoriesClient['createRepo']>
  ): ReturnType<GithubRepositoriesClient['createRepo']> {
    return this.repositories.createRepo(...args);
  }

  deleteRepo(
    ...args: Parameters<GithubRepositoriesClient['deleteRepo']>
  ): ReturnType<GithubRepositoriesClient['deleteRepo']> {
    return this.repositories.deleteRepo(...args);
  }

  deleteRepoForUser(
    ...args: Parameters<GithubRepositoriesClient['deleteRepoForUser']>
  ): ReturnType<GithubRepositoriesClient['deleteRepoForUser']> {
    return this.repositories.deleteRepoForUser(...args);
  }

  getRepoPermissions(
    ...args: Parameters<GithubRepositoriesClient['getRepoPermissions']>
  ): ReturnType<GithubRepositoriesClient['getRepoPermissions']> {
    return this.repositories.getRepoPermissions(...args);
  }

  branchExists(
    ...args: Parameters<GithubBranchesClient['branchExists']>
  ): ReturnType<GithubBranchesClient['branchExists']> {
    return this.branches.branchExists(...args);
  }

  requiresPullRequestToPush(
    ...args: Parameters<GithubBranchesClient['requiresPullRequestToPush']>
  ): ReturnType<GithubBranchesClient['requiresPullRequestToPush']> {
    return this.branches.requiresPullRequestToPush(...args);
  }

  getBranchProtectionSummary(
    ...args: Parameters<GithubBranchesClient['getBranchProtectionSummary']>
  ): ReturnType<GithubBranchesClient['getBranchProtectionSummary']> {
    return this.branches.getBranchProtectionSummary(...args);
  }

  createBranch(
    ...args: Parameters<GithubBranchesClient['createBranch']>
  ): ReturnType<GithubBranchesClient['createBranch']> {
    return this.branches.createBranch(...args);
  }

  getFileContent(
    ...args: Parameters<GithubBranchesClient['getFileContent']>
  ): ReturnType<GithubBranchesClient['getFileContent']> {
    return this.branches.getFileContent(...args);
  }

  listBranches(
    ...args: Parameters<GithubBranchesClient['listBranches']>
  ): ReturnType<GithubBranchesClient['listBranches']> {
    return this.branches.listBranches(...args);
  }

  listBranchHeadAuthors(
    ...args: Parameters<GithubBranchesClient['listBranchHeadAuthors']>
  ): ReturnType<GithubBranchesClient['listBranchHeadAuthors']> {
    return this.branches.listBranchHeadAuthors(...args);
  }

  listRepoContents(
    ...args: Parameters<GithubBranchesClient['listRepoContents']>
  ): ReturnType<GithubBranchesClient['listRepoContents']> {
    return this.branches.listRepoContents(...args);
  }

  putFileContent(
    ...args: Parameters<GithubBranchesClient['putFileContent']>
  ): ReturnType<GithubBranchesClient['putFileContent']> {
    return this.branches.putFileContent(...args);
  }

  compareBranches(
    ...args: Parameters<GithubBranchesClient['compareBranches']>
  ): ReturnType<GithubBranchesClient['compareBranches']> {
    return this.branches.compareBranches(...args);
  }

  getBranchRelation(
    ...args: Parameters<GithubBranchesClient['getBranchRelation']>
  ): ReturnType<GithubBranchesClient['getBranchRelation']> {
    return this.branches.getBranchRelation(...args);
  }

  getCommitAuthor(
    ...args: Parameters<GithubBranchesClient['getCommitAuthor']>
  ): ReturnType<GithubBranchesClient['getCommitAuthor']> {
    return this.branches.getCommitAuthor(...args);
  }

  listPullRequests(
    ...args: Parameters<GithubPullRequestsClient['listPullRequests']>
  ): ReturnType<GithubPullRequestsClient['listPullRequests']> {
    return this.pullRequests.listPullRequests(...args);
  }

  getPullRequestFiles(
    ...args: Parameters<GithubPullRequestsClient['getPullRequestFiles']>
  ): ReturnType<GithubPullRequestsClient['getPullRequestFiles']> {
    return this.pullRequests.getPullRequestFiles(...args);
  }

  createPullRequest(
    ...args: Parameters<GithubPullRequestsClient['createPullRequest']>
  ): ReturnType<GithubPullRequestsClient['createPullRequest']> {
    return this.pullRequests.createPullRequest(...args);
  }

  getPullRequest(
    ...args: Parameters<GithubPullRequestsClient['getPullRequest']>
  ): ReturnType<GithubPullRequestsClient['getPullRequest']> {
    return this.pullRequests.getPullRequest(...args);
  }

  getPullRequestChecks(
    ...args: Parameters<GithubPullRequestsClient['getPullRequestChecks']>
  ): ReturnType<GithubPullRequestsClient['getPullRequestChecks']> {
    return this.pullRequests.getPullRequestChecks(...args);
  }

  listPullRequestReviews(
    ...args: Parameters<GithubPullRequestsClient['listPullRequestReviews']>
  ): ReturnType<GithubPullRequestsClient['listPullRequestReviews']> {
    return this.pullRequests.listPullRequestReviews(...args);
  }

  submitPullRequestReview(
    ...args: Parameters<GithubPullRequestsClient['submitPullRequestReview']>
  ): ReturnType<GithubPullRequestsClient['submitPullRequestReview']> {
    return this.pullRequests.submitPullRequestReview(...args);
  }

  mergePullRequest(
    ...args: Parameters<GithubPullRequestsClient['mergePullRequest']>
  ): ReturnType<GithubPullRequestsClient['mergePullRequest']> {
    return this.pullRequests.mergePullRequest(...args);
  }

  findOpenPullRequest(
    ...args: Parameters<GithubPullRequestsClient['findOpenPullRequest']>
  ): ReturnType<GithubPullRequestsClient['findOpenPullRequest']> {
    return this.pullRequests.findOpenPullRequest(...args);
  }

  openPullRequest(
    ...args: Parameters<GithubPullRequestsClient['openPullRequest']>
  ): ReturnType<GithubPullRequestsClient['openPullRequest']> {
    return this.pullRequests.openPullRequest(...args);
  }

  deleteActionsSecret(
    ...args: Parameters<GithubActionsConfigClient['deleteActionsSecret']>
  ): ReturnType<GithubActionsConfigClient['deleteActionsSecret']> {
    return this.actionsConfig.deleteActionsSecret(...args);
  }

  listActionsSecretNames(
    ...args: Parameters<GithubActionsConfigClient['listActionsSecretNames']>
  ): ReturnType<GithubActionsConfigClient['listActionsSecretNames']> {
    return this.actionsConfig.listActionsSecretNames(...args);
  }

  setActionsSecret(
    ...args: Parameters<GithubActionsConfigClient['setActionsSecret']>
  ): ReturnType<GithubActionsConfigClient['setActionsSecret']> {
    return this.actionsConfig.setActionsSecret(...args);
  }

  setActionsSecretStrict(
    ...args: Parameters<GithubActionsConfigClient['setActionsSecretStrict']>
  ): ReturnType<GithubActionsConfigClient['setActionsSecretStrict']> {
    return this.actionsConfig.setActionsSecretStrict(...args);
  }

  setActionsVariable(
    ...args: Parameters<GithubActionsConfigClient['setActionsVariable']>
  ): ReturnType<GithubActionsConfigClient['setActionsVariable']> {
    return this.actionsConfig.setActionsVariable(...args);
  }

  setActionsVariableStrict(
    ...args: Parameters<GithubActionsConfigClient['setActionsVariableStrict']>
  ): ReturnType<GithubActionsConfigClient['setActionsVariableStrict']> {
    return this.actionsConfig.setActionsVariableStrict(...args);
  }

  ensureDeploymentEnvironment(
    ...args: Parameters<
      GithubActionsConfigClient['ensureDeploymentEnvironment']
    >
  ): ReturnType<GithubActionsConfigClient['ensureDeploymentEnvironment']> {
    return this.actionsConfig.ensureDeploymentEnvironment(...args);
  }

  listReleases(
    ...args: Parameters<GithubReleasesClient['listReleases']>
  ): ReturnType<GithubReleasesClient['listReleases']> {
    return this.releases.listReleases(...args);
  }

  getLatestRelease(
    ...args: Parameters<GithubReleasesClient['getLatestRelease']>
  ): ReturnType<GithubReleasesClient['getLatestRelease']> {
    return this.releases.getLatestRelease(...args);
  }

  releaseAssetUrl(
    ...args: Parameters<GithubReleasesClient['releaseAssetUrl']>
  ): ReturnType<GithubReleasesClient['releaseAssetUrl']> {
    return this.releases.releaseAssetUrl(...args);
  }

  listWorkflowRuns(
    ...args: Parameters<GithubWorkflowRunsClient['listWorkflowRuns']>
  ): ReturnType<GithubWorkflowRunsClient['listWorkflowRuns']> {
    return this.workflowRuns.listWorkflowRuns(...args);
  }

  getLatestWorkflowFileRun(
    ...args: Parameters<GithubWorkflowRunsClient['getLatestWorkflowFileRun']>
  ): ReturnType<GithubWorkflowRunsClient['getLatestWorkflowFileRun']> {
    return this.workflowRuns.getLatestWorkflowFileRun(...args);
  }

  getWorkflowRunJobs(
    ...args: Parameters<GithubWorkflowRunsClient['getWorkflowRunJobs']>
  ): ReturnType<GithubWorkflowRunsClient['getWorkflowRunJobs']> {
    return this.workflowRuns.getWorkflowRunJobs(...args);
  }

  getJobLogs(
    ...args: Parameters<GithubWorkflowRunsClient['getJobLogs']>
  ): ReturnType<GithubWorkflowRunsClient['getJobLogs']> {
    return this.workflowRuns.getJobLogs(...args);
  }

  dispatchWorkflow(
    ...args: Parameters<GithubWorkflowRunsClient['dispatchWorkflow']>
  ): ReturnType<GithubWorkflowRunsClient['dispatchWorkflow']> {
    return this.workflowRuns.dispatchWorkflow(...args);
  }

  dispatchReleaseWorkflow(
    ...args: Parameters<GithubWorkflowRunsClient['dispatchReleaseWorkflow']>
  ): ReturnType<GithubWorkflowRunsClient['dispatchReleaseWorkflow']> {
    return this.workflowRuns.dispatchReleaseWorkflow(...args);
  }
}
