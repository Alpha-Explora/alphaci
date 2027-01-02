import type {
  GithubOrganization,
  GithubOrganizationsResponse,
} from '@alphaci/api-contracts';
import { Inject, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

import type { AppConfig } from '#kernel/config/app.config';
import { conflict, notFound, unprocessable } from '#kernel/http/coded-errors';
import {
  AUDIT_SECURITY_PORT,
  type AuditSecurityPort,
} from '#kernel/ports/audit.port';
import {
  GITHUB_ORGANIZATION_PORT,
  type GithubOrganizationInstallation,
  type GithubOrganizationPort,
} from '#kernel/ports/github.port';
import {
  GithubOrganizationsRepository,
  type OrganizationAccessRecord,
  type StoredGithubOrganization,
} from '../infrastructure/github-organizations.repository';

function toResponse({
  id,
  login,
  isMain,
  access,
  checkedAt,
  addedAt,
}: StoredGithubOrganization): GithubOrganization {
  return { id, login, isMain, access, checkedAt, addedAt };
}

function accessRecord(
  installation: GithubOrganizationInstallation,
): OrganizationAccessRecord {
  const installed = installation.allRepositories
    ? 'ready'
    : 'selected_repositories';
  return {
    githubId: installation.organizationId,
    login: installation.login,
    installationId: installation.installationId,
    access: installation.suspended ? 'suspended' : installed,
  };
}

@Injectable()
export class GithubOrganizationsService {
  private readonly logger = new Logger(GithubOrganizationsService.name);

  constructor(
    private readonly repository: GithubOrganizationsRepository,
    @Inject(GITHUB_ORGANIZATION_PORT)
    private readonly github: GithubOrganizationPort,
    @Inject(AUDIT_SECURITY_PORT)
    private readonly auditEvents: AuditSecurityPort,
    private readonly configService: ConfigService,
  ) {}

  async list(): Promise<GithubOrganizationsResponse> {
    const organizations = await this.withMain();
    return {
      items: organizations.map(toResponse),
      installUrl: this.installUrl(),
    };
  }

  async add(actorId: string, login: string): Promise<GithubOrganization> {
    const known = await this.withMain();
    if (known.some((item) => item.login.toLowerCase() === login.toLowerCase()))
      throw this.alreadyAdded(login);

    const installation = await this.github.readOrganizationInstallation(login);
    if (!installation) {
      throw unprocessable(
        'GITHUB_APP_NOT_INSTALLED',
        `AlphaCI cannot open ${login}. Check the name, and install the AlphaCI GitHub App on it with access to all repositories.`,
      );
    }
    const added = await this.repository.add(
      accessRecord(installation),
      actorId,
    );
    if (!added) throw this.alreadyAdded(installation.login);

    await this.audit(actorId, 'added', added);
    return toResponse(added);
  }

  async check(id: string): Promise<GithubOrganization> {
    const organization = await this.findOrThrow(id);
    const installation = await this.github.readOrganizationInstallation(
      organization.login,
    );
    const replaced =
      installation !== null &&
      organization.githubId !== null &&
      String(installation.organizationId) !== organization.githubId;
    const saved = await this.repository.saveAccess(
      id,
      installation && !replaced
        ? accessRecord(installation)
        : {
            githubId: null,
            login: organization.login,
            installationId: null,
            access: 'not_installed',
          },
    );
    if (!saved) throw this.unknown();
    if (replaced) {
      throw conflict(
        'GITHUB_ORGANIZATION_REPLACED',
        `${organization.login} is now the name of a different GitHub organization, so AlphaCI does not use it.`,
      );
    }
    return toResponse(saved);
  }

  async remove(actorId: string, id: string): Promise<void> {
    const organization = await this.findOrThrow(id);
    if (organization.isMain) {
      throw conflict(
        'GITHUB_ORGANIZATION_IS_MAIN',
        'The main organization cannot be removed. The server settings name it.',
      );
    }
    if (!(await this.repository.remove(id))) throw this.unknown();
    await this.audit(actorId, 'removed', organization);
  }

  private async withMain(): Promise<StoredGithubOrganization[]> {
    const organizations = await this.repository.list();
    const login = this.github.getEnforcedOrg();
    const main = organizations.find((item) => item.isMain);
    if (!login || main?.login.toLowerCase() === login.toLowerCase())
      return organizations;

    await this.repository.setMain(await this.readMain(login));
    return this.repository.list();
  }

  private async readMain(login: string): Promise<OrganizationAccessRecord> {
    const unread = { githubId: null, login, installationId: null };
    try {
      const installation =
        await this.github.readOrganizationInstallation(login);
      return installation
        ? { ...accessRecord(installation), login }
        : { ...unread, access: 'not_installed' };
    } catch (error) {
      this.logger.warn(
        `Could not check GitHub access to the main organization ${login}: ${error instanceof Error ? error.message : String(error)}`,
      );
      return { ...unread, access: 'unchecked' };
    }
  }

  private async findOrThrow(id: string): Promise<StoredGithubOrganization> {
    const organization = await this.repository.find(id);
    if (!organization) throw this.unknown();
    return organization;
  }

  private unknown() {
    return notFound(
      'GITHUB_ORGANIZATION_NOT_FOUND',
      'This organization is not on the list.',
    );
  }

  private alreadyAdded(login: string) {
    return conflict(
      'GITHUB_ORGANIZATION_ALREADY_ADDED',
      `${login} is already on the list.`,
    );
  }

  private installUrl(): string | null {
    const slug = this.configService.getOrThrow<AppConfig>('app').github.appSlug;
    return slug
      ? `https://github.com/apps/${encodeURIComponent(slug)}/installations/new`
      : null;
  }

  private async audit(
    actorUserId: string,
    change: 'added' | 'removed',
    organization: StoredGithubOrganization,
  ): Promise<void> {
    try {
      await this.auditEvents.recordAlwaysOn({
        actorUserId,
        eventCode: `admin.github_organization.${change}`,
        message: `Admin ${change} the GitHub organization ${organization.login}`,
        metadata: {
          login: organization.login,
          githubId: organization.githubId,
        },
      });
    } catch (error) {
      this.logger.warn(
        `Audit event for the GitHub organization ${organization.login} was not recorded: ${String(error)}`,
      );
    }
  }
}
