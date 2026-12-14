import { createHash } from 'node:crypto';

import { Inject, Injectable, Logger } from '@nestjs/common';

import { QA_BRANCH } from '#kernel/config/pipeline-branches';
import {
  GITHUB_PROJECT_PORT,
  type GithubRepositoriesPort,
  type GithubAccessPort,
  type GithubBranchesPort,
} from '#kernel/ports/github.port';
import type { QaProjectRepository } from '../qa-checklists/qa-project-context.service';

export interface QaHeadsActor {
  userId: string;
  oauthToken: string | null;
}

export interface ReadHeadOptions {
  maxAgeMs?: number;
}

export type QaWriteVia = 'github_app' | 'user_token';

export interface QaWriteCredential {
  token: string;
  via: QaWriteVia;
}

export type QaUatHeadReading =
  | { kind: 'ok'; repository: QaProjectRepository; sha: string }
  | { kind: 'branch_missing'; repository: QaProjectRepository }
  | { kind: 'unreadable'; repository: QaProjectRepository };

@Injectable()
export class QaUatHeadsService {
  private readonly logger = new Logger(QaUatHeadsService.name);
  private readonly recent = new Map<
    string,
    { at: number; reading: { sha: string | null } }
  >();

  constructor(
    @Inject(GITHUB_PROJECT_PORT)
    private readonly githubService: GithubRepositoriesPort &
      GithubAccessPort &
      GithubBranchesPort,
  ) {}

  async readHeads(
    repositories: readonly QaProjectRepository[],
    actor: QaHeadsActor,
    options: ReadHeadOptions = {},
  ): Promise<QaUatHeadReading[]> {
    return Promise.all(
      repositories.map((repository) =>
        this.readHead(repository, actor, options),
      ),
    );
  }

  async readHead(
    repository: QaProjectRepository,
    actor: QaHeadsActor,
    options: ReadHeadOptions = {},
  ): Promise<QaUatHeadReading> {
    const cached = options.maxAgeMs
      ? this.recent.get(repository.repoFullName.toLowerCase())
      : undefined;
    if (cached && Date.now() - cached.at < (options.maxAgeMs ?? 0)) {
      return cached.reading.sha
        ? { kind: 'ok', repository, sha: cached.reading.sha }
        : { kind: 'branch_missing', repository };
    }
    const reading = await this.readHeadFresh(repository, actor);
    if (reading.kind !== 'unreadable') {
      this.recent.set(repository.repoFullName.toLowerCase(), {
        at: Date.now(),
        reading: { sha: reading.kind === 'ok' ? reading.sha : null },
      });
    }
    return reading;
  }

  private async readHeadFresh(
    repository: QaProjectRepository,
    actor: QaHeadsActor,
  ): Promise<QaUatHeadReading> {
    try {
      const token = await this.resolveReadToken(
        repository.repoFullName,
        actor.userId,
        actor.oauthToken,
      );
      if (!token) {
        return { kind: 'unreadable', repository };
      }
      const branches = await this.githubService.listBranches(
        token,
        repository.repoFullName,
      );
      const head = branches.find((candidate) => candidate.name === QA_BRANCH);
      return head?.commitSha
        ? { kind: 'ok', repository, sha: head.commitSha }
        : { kind: 'branch_missing', repository };
    } catch (error) {
      this.logger.warn(
        `Could not read the ${QA_BRANCH} head of ${repository.repoFullName}: ${(error as Error).message}`,
      );
      return { kind: 'unreadable', repository };
    }
  }

  async resolveReadToken(
    repoFullName: string,
    userId: string,
    oauthToken: string | null,
  ): Promise<string | null> {
    return (
      (await this.resolveInstallationToken(repoFullName, userId)) ?? oauthToken
    );
  }

  async resolveInstallationToken(
    repoFullName: string,
    userId: string,
  ): Promise<string | null> {
    const enforcedToken = await this.enforcedOrgToken(repoFullName);
    if (enforcedToken) {
      return enforcedToken;
    }

    try {
      return await this.githubService.getInstallationAccessTokenForUserRepo(
        userId,
        repoFullName,
      );
    } catch (error) {
      this.logger.debug(
        `No installation token for ${repoFullName}: ${(error as Error).message}`,
      );
      return null;
    }
  }

  async resolveWriteCredential(
    repoFullName: string,
    userId: string,
    oauthToken: string | null,
  ): Promise<QaWriteCredential | null> {
    const installation = await this.resolveInstallationToken(
      repoFullName,
      userId,
    );
    if (installation) {
      return { token: installation, via: 'github_app' };
    }
    return oauthToken ? { token: oauthToken, via: 'user_token' } : null;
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

export function fingerprintHeads(
  heads: ReadonlyArray<{ projectId: string; headSha: string }>,
): string {
  const lines = heads
    .map((head) => `${head.projectId}:${head.headSha}`)
    .sort()
    .join('\n');
  return createHash('sha256').update(lines, 'utf8').digest('hex');
}
