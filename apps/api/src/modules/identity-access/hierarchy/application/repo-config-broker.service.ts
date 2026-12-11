import { Inject, Injectable } from '@nestjs/common';
import { badRequest, forbidden } from '#kernel/http/coded-errors';

import { AuditEventPublisher } from '#kernel/events/platform-event-publisher.js';
import {
  APP_ROLE_LOOKUP,
  type AppRoleLookup,
} from '#kernel/ports/app-role.port';
import { canManageEnvVars } from '#kernel/rules/persona-access.rules';
import { HierarchyAccessService } from './hierarchy-access.service';
import {
  HIERARCHY_EVENT_CODES,
  type EnvironmentScope,
} from '../domain/hierarchy.types';
import {
  RepositoriesRepository,
  type RepositoryRecord,
} from '../infrastructure/repositories.repository';
import {
  GITHUB_SECRETS_BROKER,
  type GithubSecretsBroker,
} from './github-secrets.broker';
import { RepoConfigurationChangesRepository } from '../infrastructure/repo-configuration-changes.repository';

const VARIABLE_NAME_PATTERN = /^[A-Za-z_]\w{0,127}$/;

@Injectable()
export class RepoConfigBrokerService {
  constructor(
    private readonly repositoriesRepository: RepositoriesRepository,
    private readonly accessService: HierarchyAccessService,
    private readonly changesRepository: RepoConfigurationChangesRepository,
    @Inject(GITHUB_SECRETS_BROKER)
    private readonly secretsProvider: GithubSecretsBroker,
    private readonly auditEventsService: AuditEventPublisher,
    @Inject(APP_ROLE_LOOKUP)
    private readonly appRoleLookup: AppRoleLookup,
  ) {}

  async listConfiguration(
    repositoryId: string,
    userId: string,
  ): Promise<{
    variables: Array<{
      name: string;
      environmentScope: EnvironmentScope;
      updatedAt: string;
    }>;
    secrets: Array<{
      name: string;
      environmentScope: EnvironmentScope;
      updatedAt: string;
    }>;
  }> {
    await this.accessService.assertRepositoryVisible(repositoryId, userId);
    const [variables, secrets] = await Promise.all([
      this.changesRepository.listCurrentNames(repositoryId, 'variable'),
      this.changesRepository.listCurrentNames(repositoryId, 'secret'),
    ]);
    return { variables, secrets };
  }

  async writeVariable(
    repositoryId: string,
    userId: string,
    name: string,
    value: string,
    environmentScope: EnvironmentScope,
  ): Promise<{ written: true }> {
    return this.write(repositoryId, userId, {
      name,
      value,
      environmentScope,
      configurationType: 'variable',
    });
  }

  async writeSecret(
    repositoryId: string,
    userId: string,
    name: string,
    value: string,
    environmentScope: EnvironmentScope,
  ): Promise<{ written: true }> {
    return this.write(repositoryId, userId, {
      name,
      value,
      environmentScope,
      configurationType: 'secret',
    });
  }

  async deleteConfiguration(
    repositoryId: string,
    userId: string,
    configurationType: 'variable' | 'secret',
    name: string,
  ): Promise<{ deleted: true }> {
    if (configurationType !== 'variable' && configurationType !== 'secret') {
      throw badRequest(
        'CONFIG_TYPE_INVALID',
        'configurationType must be variable or secret',
      );
    }
    this.assertValidName(name);
    const { groupId, repository } = await this.assertWriteAccess(
      repositoryId,
      userId,
      'non_production',
    );

    const [owner, repo] = (repository.repoFullName ?? '').split('/');
    const token = await this.secretsProvider.resolveInstallationToken(userId);
    if (owner && repo) {
      if (configurationType === 'variable') {
        await this.secretsProvider.deleteVariable({ token, owner, repo, name });
      } else {
        await this.secretsProvider.deleteSecret({ token, owner, repo, name });
      }
    }

    await this.changesRepository.record({
      repositoryId,
      requestedBy: userId,
      environmentScope: 'non_production',
      configurationType,
      action: 'delete',
      variableName: name,
      approvalState: 'not_required',
      githubSyncState: 'synced',
    });

    await this.auditEventsService.recordBestEffort({
      workspaceId: groupId,
      actorUserId: userId,
      eventCode:
        configurationType === 'variable'
          ? HIERARCHY_EVENT_CODES.configurationVariableDeleted
          : HIERARCHY_EVENT_CODES.configurationSecretDeleted,
      message: `Repository ${configurationType} "${name}" deleted`,
      metadata: { repositoryId, configurationType, variableName: name },
    });

    return { deleted: true };
  }

  private async write(
    repositoryId: string,
    userId: string,
    input: {
      name: string;
      value: string;
      environmentScope: EnvironmentScope;
      configurationType: 'variable' | 'secret';
    },
  ): Promise<{ written: true }> {
    this.assertValidName(input.name);
    const { groupId, repository } = await this.assertWriteAccess(
      repositoryId,
      userId,
      input.environmentScope,
    );

    const [owner, repo] = (repository.repoFullName ?? '').split('/');
    if (!owner || !repo) {
      throw forbidden(
        'REPOSITORY_NOT_LINKED',
        'Repository has no linked GitHub full name yet',
      );
    }
    const token = await this.secretsProvider.resolveInstallationToken(userId);

    if (input.configurationType === 'variable') {
      await this.secretsProvider.writeVariable({
        token,
        owner,
        repo,
        name: input.name,
        value: input.value,
      });
    } else {
      await this.secretsProvider.writeSecret({
        token,
        owner,
        repo,
        name: input.name,
        value: input.value,
      });
    }

    await this.changesRepository.record({
      repositoryId,
      requestedBy: userId,
      environmentScope: input.environmentScope,
      configurationType: input.configurationType,
      action: 'create',
      variableName: input.name,
      approvalState: 'not_required',
      githubSyncState: 'synced',
    });

    await this.auditEventsService.recordBestEffort({
      workspaceId: groupId,
      actorUserId: userId,
      eventCode:
        input.configurationType === 'variable'
          ? HIERARCHY_EVENT_CODES.configurationVariableWritten
          : HIERARCHY_EVENT_CODES.configurationSecretWritten,
      message: `Repository ${input.configurationType} "${input.name}" written`,
      metadata: {
        repositoryId,
        configurationType: input.configurationType,
        variableName: input.name,
        environmentScope: input.environmentScope,
      },
    });

    return { written: true };
  }

  private async assertWriteAccess(
    repositoryId: string,
    userId: string,
    environmentScope: EnvironmentScope,
  ): Promise<{
    groupId: string;
    viaManager: boolean;
    repository: RepositoryRecord;
  }> {
    const { repository, viaManager } =
      await this.accessService.assertRepositoryVisible(repositoryId, userId);

    const role = await this.appRoleLookup.findAppRole(userId);
    if (!canManageEnvVars(role)) {
      throw forbidden(
        'ENV_VARS_ROLE_FORBIDDEN',
        'Only Developers and admins can change repository secrets and variables.',
      );
    }

    if (environmentScope === 'production') {
      throw forbidden(
        'PRODUCTION_CONFIG_APPROVAL_REQUIRED',
        'Production environment configuration requires the protected approval workflow, which is not yet available',
      );
    }

    return { groupId: repository.groupId, viaManager, repository };
  }

  private assertValidName(name: string): void {
    if (!VARIABLE_NAME_PATTERN.test(name)) {
      throw badRequest('CONFIG_NAME_INVALID', 'Invalid configuration name');
    }
  }
}
