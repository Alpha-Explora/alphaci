import { createHmac, timingSafeEqual } from 'node:crypto';

import { Logger, UnauthorizedException } from '@nestjs/common';

import type { GithubRepositoryDeletedEvent } from '#kernel/ports/github.port';
import type { GithubInstallationsRepository } from './github-installations.repository';

export const REPOSITORY_DELETED_EVENT = 'repository.deleted';
export const REPOSITORY_CHANGED_EVENT = 'repository.changed';

const CHANGE_ACTIONS: ReadonlySet<unknown> = new Set([
  'renamed',
  'archived',
  'unarchived',
]);

export type RepositoryDeletedEvent = GithubRepositoryDeletedEvent;

export const TEAM_MEMBERSHIP_CHANGED_EVENT = 'team.membership.changed';

export interface TeamMembershipChangedEvent {
  action: string;
  login: string;
  teamSlug: string;
  installationId: number;
  organizationLogin: string | null;
}

export interface GithubWebhookTokenOps {
  createInstallationAccessToken(installationId: number): Promise<string>;
  fetchInstallationRepositories(token: string): Promise<string[]>;
}

export interface GithubWebhookProcessorDeps {
  getWebhookSecret(): string;
  installations: GithubInstallationsRepository;
  tokens: GithubWebhookTokenOps;
  emit(event: string, payload: unknown): void;
}

export class GithubWebhookProcessor {
  private readonly logger = new Logger(GithubWebhookProcessor.name);

  private readonly eventHandlers: Record<
    string,
    (body: Record<string, unknown>) => Promise<void> | void
  > = {
    repository: (body) => this.handleRepositoryEvent(body),
    membership: (body) => this.handleMembershipEvent(body),
    installation: (body) => this.handleInstallationEvent(body),
    installation_repositories: (body) =>
      this.handleInstallationRepositoriesEvent(body),
  };

  constructor(private readonly deps: GithubWebhookProcessorDeps) {}

  async handleWebhook(
    signature: string | undefined,
    eventName: string | undefined,
    deliveryId: string | undefined,
    rawBody: Buffer | undefined,
    payload: unknown,
  ): Promise<{ accepted: boolean; duplicate?: boolean }> {
    const appWebhookSecret = this.deps.getWebhookSecret();
    if (!appWebhookSecret) {
      throw new UnauthorizedException(
        'GitHub webhook secret is not configured.',
      );
    }
    if (!signature || !eventName || !deliveryId || !rawBody) {
      throw new UnauthorizedException(
        'Missing GitHub webhook headers or raw body.',
      );
    }

    const expected = `sha256=${createHmac('sha256', appWebhookSecret)
      .update(rawBody)
      .digest('hex')}`;
    const signatureBuffer = Buffer.from(signature);
    const expectedBuffer = Buffer.from(expected);
    if (
      signatureBuffer.length !== expectedBuffer.length ||
      !timingSafeEqual(signatureBuffer, expectedBuffer)
    ) {
      throw new UnauthorizedException('Invalid GitHub webhook signature.');
    }

    const claimed = await this.deps.installations.beginWebhookDelivery(
      deliveryId,
      eventName,
    );
    if (!claimed) {
      return { accepted: true, duplicate: true };
    }

    try {
      await this.processWebhookEvent(eventName, payload);
      await this.deps.installations.completeWebhookDelivery(deliveryId);
      return { accepted: true };
    } catch (error) {
      await this.deps.installations.releaseWebhookDelivery(deliveryId);
      throw error;
    }
  }

  private async processWebhookEvent(
    eventName: string,
    payload: unknown,
  ): Promise<void> {
    if (!payload || typeof payload !== 'object') return;
    const body = payload as Record<string, unknown>;
    if (!Object.hasOwn(this.eventHandlers, eventName)) return;
    const handler = this.eventHandlers[eventName];
    if (!handler) return;
    await handler(body);
  }

  private handleRepositoryEvent(body: Record<string, unknown>): void {
    if (CHANGE_ACTIONS.has(body['action'])) {
      this.deps.emit(REPOSITORY_CHANGED_EVENT, undefined);
    }
    if (body['action'] !== 'deleted') return;

    const repository = body['repository'];
    if (repository && typeof repository === 'object') {
      const fullName = (repository as Record<string, unknown>)['full_name'];
      if (typeof fullName === 'string' && fullName.trim().length > 0) {
        const event: RepositoryDeletedEvent = { repoFullName: fullName };
        this.deps.emit(REPOSITORY_DELETED_EVENT, event);
      } else {
        this.logger.warn(
          `Ignoring repository.deleted webhook with missing/invalid full_name`,
        );
      }
    } else {
      this.logger.warn(
        `Ignoring repository.deleted webhook with missing repository object`,
      );
    }
  }

  private handleMembershipEvent(body: Record<string, unknown>): void {
    const installation = body['installation'];
    if (!installation || typeof installation !== 'object') return;
    const installationId = Number(
      (installation as Record<string, unknown>)['id'],
    );
    if (!Number.isInteger(installationId) || installationId < 1) return;

    const action = body['action'];
    const member = body['member'];
    const team = body['team'];
    const organization = body['organization'];
    const login =
      member && typeof member === 'object'
        ? (member as Record<string, unknown>)['login']
        : undefined;
    const teamSlug =
      team && typeof team === 'object'
        ? (team as Record<string, unknown>)['slug']
        : undefined;
    const organizationLogin =
      organization && typeof organization === 'object'
        ? (organization as Record<string, unknown>)['login']
        : undefined;

    if (
      typeof action === 'string' &&
      typeof login === 'string' &&
      login.trim().length > 0 &&
      typeof teamSlug === 'string'
    ) {
      const event: TeamMembershipChangedEvent = {
        action,
        login,
        teamSlug,
        installationId,
        organizationLogin:
          typeof organizationLogin === 'string' ? organizationLogin : null,
      };
      this.deps.emit(TEAM_MEMBERSHIP_CHANGED_EVENT, event);
    } else {
      this.logger.warn(
        'Ignoring membership webhook with missing action/member.login/team.slug',
      );
    }
  }

  private async handleInstallationEvent(
    body: Record<string, unknown>,
  ): Promise<void> {
    const installation = body['installation'];
    if (!installation || typeof installation !== 'object') return;
    const installationId = Number(
      (installation as Record<string, unknown>)['id'],
    );
    if (!Number.isInteger(installationId) || installationId < 1) return;

    const action = body['action'];
    if (action === 'deleted') {
      await this.deps.installations.deleteInstallation(installationId);
    } else if (action === 'suspend') {
      await this.deps.installations.setSuspended(installationId, true);
    } else if (action === 'unsuspend') {
      await this.deps.installations.setSuspended(installationId, false);
    }
  }

  private async handleInstallationRepositoriesEvent(
    body: Record<string, unknown>,
  ): Promise<void> {
    const installation = body['installation'];
    if (!installation || typeof installation !== 'object') return;
    const installationId = Number(
      (installation as Record<string, unknown>)['id'],
    );
    if (!Number.isInteger(installationId) || installationId < 1) return;

    const token =
      await this.deps.tokens.createInstallationAccessToken(installationId);
    const repos = await this.deps.tokens.fetchInstallationRepositories(token);
    await this.deps.installations.replaceRepos(installationId, repos);
  }
}
