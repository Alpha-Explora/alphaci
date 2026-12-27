import { Inject, Injectable, Logger } from '@nestjs/common';

import { DatabaseService } from '#kernel/db/database.service';
import { AuditEventPublisher } from '#kernel/events/platform-event-publisher.js';
import { conflict, notFound } from '#kernel/http/coded-errors';
import {
  GITHUB_PROJECT_PORT,
  type GithubAccessPort,
  type GithubRepositoriesPort,
  type GitHubRepositoryState,
} from '#kernel/ports/github.port';
import {
  LINKED_REPOSITORIES,
  type LinkedRepositoriesPort,
  type LinkedRepository,
} from '#kernel/ports/linked-repositories.port';
import type { RepositorySyncPort } from '#kernel/ports/repository-sync.port';
import { ProjectGithubTokenResolver } from '../github-activity/project-github-token.resolver';
import { RepositoryRenamer } from './repository-renamer';

export const REFRESH_INTERVAL_MS = 60_000;
export const NAME_CHECK_INTERVAL_MS = 10_000;
export const REFRESH_BUDGET_MS = 2_500;
const GITHUB_SETTLE_MS = 15_000;

const ownerOf = (repoFullName: string) =>
  repoFullName.split('/')[0]?.toLowerCase();

@Injectable()
export class RepositorySyncService implements RepositorySyncPort {
  private readonly logger = new Logger(RepositorySyncService.name);
  private readonly running = new Map<string, Promise<void>>();
  private readonly checkedAt = new Map<string, number>();
  private readonly changedAt = new Map<string, number>();

  constructor(
    @Inject(LINKED_REPOSITORIES)
    private readonly linked: LinkedRepositoriesPort,
    @Inject(GITHUB_PROJECT_PORT)
    private readonly github: GithubRepositoriesPort & GithubAccessPort,
    private readonly tokens: ProjectGithubTokenResolver,
    private readonly renamer: RepositoryRenamer,
    private readonly database: DatabaseService,
    private readonly audit: AuditEventPublisher,
  ) {}

  async refreshAll(intervalMs = REFRESH_INTERVAL_MS): Promise<void> {
    if (!this.database.isEnabled() || !this.github.getEnforcedOrg()) return;
    await this.withinBudget(
      this.once('all', intervalMs, () => this.checkOrganization()),
    );
  }

  async refreshProject(projectId: string): Promise<LinkedRepository | null> {
    await this.withinBudget(
      this.once(`project:${projectId}`, REFRESH_INTERVAL_MS, () =>
        this.checkProject(projectId),
      ),
    );
    return this.linked.findByProject(projectId);
  }

  async renameRepository(
    repositoryId: string,
    name: string,
    actorUserId: string,
  ): Promise<void> {
    const repository = await this.requireRepository(repositoryId);
    const from = repository.repoFullName;
    const wanted = `${from.split('/')[0] ?? ''}/${name}`;
    if (wanted === from) return;
    if (repository.archived) {
      throw conflict(
        'REPOSITORY_ARCHIVED',
        'Restore this repository before you rename it.',
      );
    }
    if (!(await this.freeName(repository, wanted, new Set()))) {
      throw conflict(
        'REPOSITORY_NAME_TAKEN',
        `Another repository in AlphaCI is called ${wanted}.`,
      );
    }
    const state = await this.github.updateRepository(
      await this.requireToken(repository),
      from,
      { name },
    );
    this.changedAt.set(repositoryId, Date.now());
    await this.renamer.rename({ from, to: state.fullName });
    await this.linked.saveGithubId(repositoryId, String(state.id));
    await this.record(
      repository,
      'renamed',
      `Repository "${from}" renamed to "${state.fullName}"`,
      { from, to: state.fullName },
      actorUserId,
    );
  }

  async setArchived(
    repositoryId: string,
    archived: boolean,
    actorUserId: string,
  ): Promise<void> {
    const repository = await this.requireRepository(repositoryId);
    if (repository.archived === archived) return;
    const state = await this.github.updateRepository(
      await this.requireToken(repository),
      repository.repoFullName,
      { archived },
    );
    this.changedAt.set(repositoryId, Date.now());
    await this.linked.setArchived(repositoryId, state.archived);
    await this.linked.saveGithubId(repositoryId, String(state.id));
    const change = archived ? 'archived' : 'restored';
    await this.record(
      repository,
      change,
      `Repository "${repository.repoFullName}" ${change}`,
      {},
      actorUserId,
    );
  }

  async confirmName(projectId: string, reportedName: string): Promise<boolean> {
    await this.once(`name:${projectId}`, NAME_CHECK_INTERVAL_MS, () =>
      this.checkProject(projectId),
    );
    const repository = await this.linked.findByProject(projectId);
    return repository?.repoFullName === reportedName;
  }

  private async requireRepository(
    repositoryId: string,
  ): Promise<LinkedRepository> {
    const repository = await this.linked.findById(repositoryId);
    if (!repository) {
      throw notFound('REPOSITORY_NOT_FOUND', 'Repository not found');
    }
    return repository;
  }

  private async requireToken(repository: LinkedRepository): Promise<string> {
    const token = await this.tokens.installationToken(
      repository.repoFullName,
      repository.createdBy ?? '',
    );
    if (!token) {
      throw conflict(
        'GITHUB_APP_REQUIRED',
        `The AlphaCI GitHub App cannot reach ${repository.repoFullName}.`,
      );
    }
    return token;
  }

  private async checkProject(projectId: string): Promise<void> {
    const repository = await this.linked.findByProject(projectId);
    if (repository) await this.check(repository, new Set());
  }

  private async checkOrganization(): Promise<void> {
    const settledBefore = Date.now() - GITHUB_SETTLE_MS;
    const { accessToken, ownerLogin } =
      await this.github.getOrganizationProvisioningContextByLogin(
        this.github.getEnforcedOrg(),
      );
    const [{ repositories }, linked] = await Promise.all([
      this.github.listInstallationRepositories(accessToken),
      this.linked.listAll(),
    ]);
    const byId = new Map(
      repositories.map((state) => [String(state.id), state]),
    );
    const byName = new Map(
      repositories.map((state) => [state.fullName.toLowerCase(), state]),
    );
    for (const { repositoryId, repoFullName } of linked) {
      if (ownerOf(repoFullName) !== ownerLogin.toLowerCase()) continue;
      if ((this.changedAt.get(repositoryId) ?? 0) > settledBefore) continue;
      const repository = await this.linked.findById(repositoryId);
      if (!repository) continue;
      const state = repository.githubRepoId
        ? byId.get(repository.githubRepoId)
        : byName.get(repository.repoFullName.toLowerCase());
      if (state) await this.apply(repository, state, new Set());
      else if (!repository.githubRepoId)
        await this.check(repository, new Set());
    }
  }

  private async check(
    repository: LinkedRepository,
    visited: Set<string>,
  ): Promise<void> {
    const token = await this.tokens.installationToken(
      repository.repoFullName,
      repository.createdBy ?? '',
    );
    if (!token) return;
    const state = await this.github.getRepositoryState(
      token,
      repository.githubRepoId
        ? { id: repository.githubRepoId }
        : { fullName: repository.repoFullName },
    );
    if (state) await this.apply(repository, state, visited);
  }

  private async apply(
    repository: LinkedRepository,
    state: GitHubRepositoryState,
    visited: Set<string>,
  ): Promise<void> {
    if (!repository.githubRepoId) {
      await this.linked.saveGithubId(repository.repositoryId, String(state.id));
    }
    if (repository.repoFullName !== state.fullName) {
      await this.followRename(repository, state.fullName, visited);
    }
    if (repository.archived !== state.archived) {
      await this.linked.setArchived(repository.repositoryId, state.archived);
      await this.record(
        repository,
        state.archived ? 'archived' : 'restored',
        `Repository "${state.fullName}" was ${state.archived ? 'archived' : 'restored'} on GitHub`,
        {},
      );
    }
  }

  private async followRename(
    repository: LinkedRepository,
    to: string,
    visited: Set<string>,
  ): Promise<void> {
    const from = repository.repoFullName;
    if (ownerOf(from) !== ownerOf(to)) {
      this.logger.warn(`${from} moved to ${to}. Its name is left as it was.`);
      return;
    }
    if (!(await this.freeName(repository, to, visited))) {
      this.logger.warn(`${from} is now ${to}, a name another one still holds.`);
      return;
    }
    await this.renamer.rename({ from, to });
    await this.record(
      repository,
      'renamed',
      `Repository "${from}" was renamed to "${to}" on GitHub`,
      { from, to },
    );
  }

  private async freeName(
    repository: LinkedRepository,
    name: string,
    visited: Set<string>,
  ): Promise<boolean> {
    visited.add(repository.repositoryId);
    const holder = await this.linked.findByFullName(name);
    if (!holder || holder.repositoryId === repository.repositoryId) return true;
    if (!holder.githubRepoId || visited.has(holder.repositoryId)) return false;
    await this.check(holder, visited);
    return (await this.linked.findByFullName(name)) === null;
  }

  private async record(
    repository: LinkedRepository,
    change: 'renamed' | 'archived' | 'restored',
    message: string,
    metadata: Record<string, unknown>,
    actorUserId: string | null = null,
  ): Promise<void> {
    await this.audit.recordBestEffort({
      workspaceId: repository.groupId,
      actorUserId,
      projectId: repository.projectId,
      eventCode: `hierarchy.repository.${change}`,
      message,
      metadata: {
        ...metadata,
        groupId: repository.groupId,
        repositoryId: repository.repositoryId,
        source: actorUserId ? 'alphaci' : 'github',
      },
    });
  }

  private once(
    key: string,
    intervalMs: number,
    work: () => Promise<void>,
  ): Promise<void> {
    const current = this.running.get(key);
    if (current) return current;
    if (Date.now() - (this.checkedAt.get(key) ?? 0) < intervalMs)
      return Promise.resolve();
    const run = work()
      .catch((error: unknown) => {
        this.logger.warn(
          `Could not read repository names from GitHub: ${String(error)}`,
        );
      })
      .finally(() => {
        this.checkedAt.set(key, Date.now());
        this.running.delete(key);
      });
    this.running.set(key, run);
    return run;
  }

  private async withinBudget(work: Promise<void>): Promise<void> {
    let timer: NodeJS.Timeout | undefined;
    const budget = new Promise<void>((resolve) => {
      timer = setTimeout(resolve, REFRESH_BUDGET_MS);
    });
    await Promise.race([work, budget]);
    clearTimeout(timer);
  }
}
