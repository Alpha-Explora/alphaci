import { Inject, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

import type {
  AppConfig,
  GithubTeamRoleSyncMode,
} from '#kernel/config/app.config';
import {
  PLATFORM_ADMIN_PORT,
  type PlatformAdminPort,
  type PlatformAppRole as AppRole,
} from '#kernel/ports/platform-admin.port';
import { AuditEventPublisher } from '#kernel/events/platform-event-publisher.js';
import {
  GITHUB_ORGANIZATION_PORT,
  type GithubOrganizationPort,
  type GithubTeamMembershipChangedEvent,
} from '#kernel/ports/github.port';
import { GithubInstallationsRepository } from '../infrastructure/github-installations.repository';

function describeError(error: unknown): string {
  if (error instanceof Error) return error.message;
  if (typeof error === 'string') return error;
  return JSON.stringify(error) ?? 'unknown error';
}

export type RoleSyncOutcome =
  | { status: 'disabled' }
  | { status: 'pinned'; role: AppRole }
  | { status: 'unknown' }
  | { status: 'unchanged'; role: AppRole }
  | { status: 'updated'; from: AppRole; to: AppRole };

export function combineLowerTeamReads(
  inLeadTeam: boolean | null,
  inQaTeam: boolean | null,
  inDeveloperTeam: boolean | null,
): AppRole | null {
  if (inQaTeam === true) return 'qa';
  if (inQaTeam === null) return null;
  if (inDeveloperTeam === true) return 'member';
  if (inLeadTeam === false && inDeveloperTeam === false) return 'member';
  return null;
}

export function deriveReconciledRole(
  user: { login: string; appRole: AppRole },
  leads: ReadonlySet<string>,
  qa: ReadonlySet<string>,
  qaRosterKnown: boolean,
): AppRole | null {
  if (user.appRole === 'admin') return null;
  const login = user.login.toLowerCase();
  if (leads.has(login)) return 'lead';
  if (qaRosterKnown) return qa.has(login) ? 'qa' : 'member';
  return user.appRole === 'qa' ? null : 'member';
}

@Injectable()
export class GithubTeamRoleService {
  private readonly logger = new Logger(GithubTeamRoleService.name);

  constructor(
    private readonly configService: ConfigService,
    @Inject(GITHUB_ORGANIZATION_PORT)
    private readonly githubService: GithubOrganizationPort,
    @Inject(PLATFORM_ADMIN_PORT)
    private readonly roleAccess: PlatformAdminPort,
    private readonly auditEventsService: AuditEventPublisher,
    private readonly installationsRepository: GithubInstallationsRepository,
  ) {
    this.githubService.onTeamMembershipChanged(
      (event: GithubTeamMembershipChangedEvent) => {
        this.handleMembershipEvent(event).catch((error: unknown) => {
          this.logger.warn(
            `Failed to process membership webhook for ${event.login}: ${describeError(error)}`,
          );
        });
      },
    );
  }

  private async handleMembershipEvent(
    event: GithubTeamMembershipChangedEvent,
  ): Promise<void> {
    if (this.mode !== 'enforce') return;

    const { leadTeamSlug, qaTeamSlug, developerTeamSlug } = this.config.github;
    const slug = event.teamSlug.toLowerCase();
    const roleTeams = [leadTeamSlug, qaTeamSlug, developerTeamSlug].map((s) =>
      s.toLowerCase(),
    );
    if (!roleTeams.includes(slug)) return;

    const roleOrg = this.githubService.getEnforcedOrg();
    if (event.organizationLogin?.toLowerCase() !== roleOrg.toLowerCase()) {
      this.logger.log(
        `Ignoring membership webhook for ${event.login}: it came from ${event.organizationLogin ?? 'an unnamed organization'}, and roles follow ${roleOrg}.`,
      );
      return;
    }

    await this.syncFromMembershipEvent({
      login: event.login,
      installationId: event.installationId,
    });
  }

  get mode(): GithubTeamRoleSyncMode {
    return this.config.github.teamRoleSync;
  }

  get enabled(): boolean {
    return this.mode !== 'off';
  }

  async resolveRoleFromTeams(
    login: string,
    token: string,
  ): Promise<AppRole | null> {
    const { leadTeamSlug, qaTeamSlug, developerTeamSlug } = this.config.github;

    const inLeadTeam = await this.githubService.getTeamMembership(
      leadTeamSlug,
      login,
      token,
    );
    if (inLeadTeam === true) return 'lead';

    const inQaTeam = await this.githubService.getTeamMembership(
      qaTeamSlug,
      login,
      token,
    );
    const inDeveloperTeam = await this.githubService.getTeamMembership(
      developerTeamSlug,
      login,
      token,
    );

    return combineLowerTeamReads(inLeadTeam, inQaTeam, inDeveloperTeam);
  }

  async syncRoleForUser(input: {
    userId: string;
    login: string;
    token: string;
    isOrgOwner?: boolean;
    trigger: string;
  }): Promise<RoleSyncOutcome> {
    if (this.mode !== 'enforce') return { status: 'disabled' };

    const { role: currentRole, source } =
      await this.roleAccess.findAppRoleWithSource(input.userId);

    if (source === 'manual') return { status: 'pinned', role: currentRole };

    const derived = input.isOrgOwner
      ? 'admin'
      : await this.resolveRoleFromTeams(input.login, input.token);

    if (derived === null) {
      this.logger.warn(
        `Team role sync for ${input.login} (${input.trigger}): GitHub unreadable, leaving app_role='${currentRole}' unchanged.`,
      );
      return { status: 'unknown' };
    }

    if (currentRole === 'admin' && derived !== 'admin') {
      return { status: 'unchanged', role: currentRole };
    }

    if (derived === currentRole) return { status: 'unchanged', role: derived };

    await this.roleAccess.setAppRole(input.userId, derived, 'github_team');

    await this.recordRoleChange({
      userId: input.userId,
      login: input.login,
      from: currentRole,
      to: derived,
      trigger: input.trigger,
    });

    this.logger.log(
      `Team role sync for ${input.login} (${input.trigger}): app_role ${currentRole} → ${derived}.`,
    );
    return { status: 'updated', from: currentRole, to: derived };
  }

  async resolveSeedRole(
    login: string,
    token: string,
    isOrgOwner: boolean,
  ): Promise<AppRole | null> {
    if (!this.enabled) return null;
    if (isOrgOwner) return 'admin';

    const fromUserToken = await this.resolveRoleFromTeams(login, token);
    if (fromUserToken !== null) return fromUserToken;

    return this.resolveRoleFromTeamsAsApp(login);
  }

  private async resolveRoleFromTeamsAsApp(
    login: string,
  ): Promise<AppRole | null> {
    const org = this.githubService.getEnforcedOrg();
    if (!org) return null;

    try {
      const installationId =
        await this.installationsRepository.findInstallationIdByAccountLogin(
          org,
        );
      if (installationId === null) {
        this.logger.warn(
          `Seed role for ${login}: no GitHub App installation for org ${org}, so the team check stays unresolved.`,
        );
        return null;
      }

      const token =
        await this.githubService.createInstallationAccessToken(installationId);
      return await this.resolveRoleFromTeams(login, token);
    } catch (error) {
      this.logger.warn(
        `Seed role for ${login}: installation-token team check failed: ${describeError(error)}`,
      );
      return null;
    }
  }

  async syncFromMembershipEvent(input: {
    login: string;
    installationId: number;
  }): Promise<RoleSyncOutcome> {
    if (this.mode !== 'enforce') return { status: 'disabled' };

    const userId = await this.roleAccess.findUserIdByGithubLogin(input.login);
    if (!userId) {
      return { status: 'unknown' };
    }

    let token: string;
    try {
      token = await this.githubService.createInstallationAccessToken(
        input.installationId,
      );
    } catch (error) {
      this.logger.warn(
        `Membership webhook for ${input.login}: could not mint an installation token: ${describeError(error)}`,
      );
      return { status: 'unknown' };
    }

    return this.syncRoleForUser({
      userId,
      login: input.login,
      token,
      trigger: 'webhook:membership',
    });
  }

  async reconcileAll(): Promise<{
    status: 'disabled' | 'unreadable' | 'completed';
    checked?: number;
    updated?: number;
  }> {
    if (this.mode !== 'enforce') return { status: 'disabled' };

    const org = this.githubService.getEnforcedOrg();
    const installationId =
      await this.installationsRepository.findInstallationIdByAccountLogin(org);
    if (!installationId) {
      this.logger.warn(
        `Role reconciliation skipped: no GitHub App installation found for org ${org}.`,
      );
      return { status: 'unreadable' };
    }

    const { leadTeamSlug, qaTeamSlug, developerTeamSlug } = this.config.github;
    let leadMembers: string[] | null;
    let qaMembers: string[] | null;
    let developerMembers: string[] | null;
    try {
      const token =
        await this.githubService.createInstallationAccessToken(installationId);
      [leadMembers, qaMembers, developerMembers] = await Promise.all([
        this.githubService.readTeamRoster(leadTeamSlug, token),
        this.githubService.readTeamRoster(qaTeamSlug, token),
        this.githubService.readTeamRoster(developerTeamSlug, token),
      ]);
    } catch (error) {
      this.logger.warn(
        `Role reconciliation could not read team rosters: ${describeError(error)}`,
      );
      return { status: 'unreadable' };
    }

    if (leadMembers === null || developerMembers === null) {
      this.logger.warn(
        'Role reconciliation skipped: the lead or developer team roster could not be read.',
      );
      return { status: 'unreadable' };
    }

    if (leadMembers.length === 0 && developerMembers.length === 0) {
      this.logger.warn(
        'Role reconciliation skipped: both team rosters came back empty, which is indistinguishable from an unreadable response.',
      );
      return { status: 'unreadable' };
    }

    const leads = new Set(leadMembers.map((login) => login.toLowerCase()));
    const qa = new Set((qaMembers ?? []).map((login) => login.toLowerCase()));
    const qaRosterKnown = qa.size > 0;
    const users = await this.roleAccess.listGithubTeamSyncedUsers();

    let updated = 0;
    for (const user of users) {
      const derived = deriveReconciledRole(user, leads, qa, qaRosterKnown);
      if (derived === null || derived === user.appRole) continue;

      await this.roleAccess.setAppRole(user.id, derived, 'github_team');
      await this.recordRoleChange({
        userId: user.id,
        login: user.login,
        from: user.appRole,
        to: derived,
        trigger: 'reconcile',
      });
      updated += 1;
    }

    if (updated > 0) {
      this.logger.log(
        `Role reconciliation updated ${String(updated)} of ${String(users.length)} synced users.`,
      );
    }
    return { status: 'completed', checked: users.length, updated };
  }

  private async recordRoleChange(input: {
    userId: string;
    login: string;
    from: AppRole;
    to: AppRole;
    trigger: string;
  }): Promise<void> {
    await this.auditEventsService.recordBestEffort({
      actorUserId: null,
      eventCode: 'user.app_role.synced',
      message: `app_role ${input.from} → ${input.to} from GitHub teams (${input.trigger})`,
      metadata: {
        targetUserId: input.userId,
        login: input.login,
        from: input.from,
        to: input.to,
        trigger: input.trigger,
        source: 'github_team',
      },
    });
  }

  private get config(): AppConfig {
    return this.configService.getOrThrow<AppConfig>('app');
  }
}
