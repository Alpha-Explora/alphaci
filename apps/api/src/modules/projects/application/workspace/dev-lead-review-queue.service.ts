import type {
  WaitingPullRequest,
  WaitingPullRequestsResponse,
} from '@alphaci/api-contracts';
import { Inject, Injectable, Logger } from '@nestjs/common';

import {
  GITHUB_PROJECT_PORT,
  type GithubPullRequestsPort,
} from '#kernel/ports/github.port';
import {
  PROJECT_DEV_LEADS,
  type LedRepository,
  type ProjectDevLeadPort,
} from '#kernel/ports/project-dev-lead.port';
import {
  latestVerdict,
  reviewState,
  sameLogin,
  waitsForDevLead,
} from '../../domain/dev-lead-review.rules';
import { ProjectsRepository } from '../../infrastructure/projects.repository';
import { ProjectGithubTokenResolver } from '../github-activity/project-github-token.resolver';

const REPOSITORY_BATCH = 5;

interface Reviewer {
  userId: string;
  login: string | null;
  oauthToken: string | null;
}

@Injectable()
export class DevLeadReviewQueueService {
  private readonly logger = new Logger(DevLeadReviewQueueService.name);

  constructor(
    @Inject(PROJECT_DEV_LEADS)
    private readonly devLeads: ProjectDevLeadPort,
    @Inject(GITHUB_PROJECT_PORT)
    private readonly github: Pick<
      GithubPullRequestsPort,
      'listPullRequests' | 'getPullRequest' | 'listPullRequestReviews'
    >,
    private readonly projects: ProjectsRepository,
    private readonly tokens: ProjectGithubTokenResolver,
  ) {}

  async waitingFor(
    userId: string,
    groupId: string | null,
    oauthToken: string | null,
  ): Promise<WaitingPullRequestsResponse> {
    const repositories = await this.devLeads.listRepositoriesLedBy(
      userId,
      groupId,
    );
    if (repositories.length === 0) return { items: [], incomplete: false };
    const login = await this.projects.findUserLogin(userId);
    const reviewer = { userId, login, oauthToken };
    const items: WaitingPullRequest[] = [];
    let incomplete = false;
    for (let at = 0; at < repositories.length; at += REPOSITORY_BATCH) {
      const batch = repositories.slice(at, at + REPOSITORY_BATCH);
      const results = await Promise.allSettled(
        batch.map((repository) => this.waitingIn(repository, reviewer)),
      );
      for (const result of results) {
        if (result.status === 'fulfilled') {
          items.push(...result.value);
        } else {
          incomplete = true;
          this.logger.warn(
            `Could not read waiting pull requests: ${String(result.reason)}`,
          );
        }
      }
    }
    items.sort((left, right) => left.updatedAt.localeCompare(right.updatedAt));
    return { items, incomplete };
  }

  private async waitingIn(
    repository: LedRepository,
    reviewer: Reviewer,
  ): Promise<WaitingPullRequest[]> {
    const token = await this.tokens.installationFirst(
      repository.repoFullName,
      reviewer.userId,
      reviewer.oauthToken,
    );
    if (!token) {
      throw new Error(`no GitHub token for ${repository.repoFullName}`);
    }
    const open = await this.github.listPullRequests(
      token,
      repository.repoFullName,
      'open',
    );
    const candidates = open.filter(
      (pullRequest) =>
        !pullRequest.draft &&
        waitsForDevLead(pullRequest.baseRef) &&
        !sameLogin(pullRequest.author, reviewer.login),
    );
    const found = await Promise.all(
      candidates.map(async (pullRequest): Promise<WaitingPullRequest[]> => {
        const [detail, reviews] = await Promise.all([
          this.github.getPullRequest(
            token,
            repository.repoFullName,
            pullRequest.number,
          ),
          this.github.listPullRequestReviews(
            token,
            repository.repoFullName,
            pullRequest.number,
          ),
        ]);
        const state = reviewState(
          latestVerdict(reviews, reviewer.login),
          detail?.headSha ?? '',
        );
        if (state !== 'waiting' && state !== 'outdated') return [];
        return [
          {
            projectId: repository.projectId,
            projectName: repository.projectName,
            repository: repository.name,
            number: pullRequest.number,
            title: pullRequest.title,
            headRef: pullRequest.headRef,
            baseRef: pullRequest.baseRef,
            author: pullRequest.author,
            updatedAt: pullRequest.updatedAt,
            state,
          },
        ];
      }),
    );
    return found.flat();
  }
}
