import {
  BadRequestException,
  Injectable,
  InternalServerErrorException,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

import type { AppConfig } from '#kernel/config/app.config';
import {
  VERCEL_ALIAS_VARIABLE,
  vercelAliasHost,
  vercelAutomationBypassSecretName,
  vercelCiSecretNames,
} from '#kernel/ports/workflow-fragment.port';
import { EnvTokenEncryptionService } from '../../../application/encryption.service';
import type {
  DeploymentTargetSummary,
  EnvTargetSlot,
} from '../../../core/deployments.types';
import { ProviderConnectionsRepository } from '../../repositories/provider-connections.repository';
import type {
  ProviderCiSecretsInstaller,
  ProviderCiSecretsInstallerInput,
  ProviderCiSecretsInstallResult,
} from '../../../application/ports/provider-ci-secrets-installer.port';
import {
  GITHUB_ACTIONS_SECRETS,
  type GithubActionsSecretsPort,
} from '../../../application/ports/github-actions-secrets.port';
import { Inject } from '@nestjs/common';
import { VercelEnvClient } from './vercel-env.client';

export interface InstallVercelCiSecretsInput {
  githubAccessToken: string;
  repoFullName: string;
  userId: string;
  providerConnectionId: string | null;
  target: DeploymentTargetSummary;
}

export interface VercelCiSecretNames {
  [key: string]: string;
  token: string;
  orgId: string;
  projectId: string;
  automationBypassSecret?: string;
}

export interface VercelCiVariableNames {
  [key: string]: string;
  alias: string;
}

@Injectable()
export class VercelCiSecretsService implements ProviderCiSecretsInstaller {
  readonly provider = 'vercel';
  private readonly logger = new Logger(VercelCiSecretsService.name);

  constructor(
    @Inject(GITHUB_ACTIONS_SECRETS)
    private readonly githubService: GithubActionsSecretsPort,
    private readonly providerConnectionsRepository: ProviderConnectionsRepository,
    private readonly encryptionService: EnvTokenEncryptionService,
    private readonly configService: ConfigService,
    private readonly vercelEnvClient: VercelEnvClient,
  ) {}

  supports(target: DeploymentTargetSummary): boolean {
    return (
      target.provider === this.provider &&
      target.deploymentStrategy === 'vercel_ci_pushed'
    );
  }

  async installForTarget(
    input: ProviderCiSecretsInstallerInput,
  ): Promise<ProviderCiSecretsInstallResult> {
    if (!this.supports(input.target)) {
      return {
        githubSecrets: this.vercelSecretNames(
          input.target.slot,
          input.environmentSlug,
        ),
      };
    }

    const [owner, repo] = this.parseRepoFullName(input.repoFullName);
    const secretNames = this.vercelSecretNames(
      input.target.slot,
      input.environmentSlug,
    );
    const vercelOrgId = this.requireProviderMetadataString(
      input.target.providerMetadata,
      'vercelOrgId',
    );
    const vercelToken = await this.resolveVercelToken(input);

    await this.githubService.setActionsSecretStrict(
      input.githubAccessToken,
      owner,
      repo,
      secretNames.token,
      vercelToken,
    );
    await this.githubService.setActionsSecretStrict(
      input.githubAccessToken,
      owner,
      repo,
      secretNames.orgId,
      vercelOrgId,
    );
    await this.githubService.setActionsSecretStrict(
      input.githubAccessToken,
      owner,
      repo,
      secretNames.projectId,
      input.target.providerProjectId,
    );

    const variableNames = this.vercelVariableNames();
    await this.githubService.setActionsVariableStrict(
      input.githubAccessToken,
      owner,
      repo,
      variableNames.alias,
      vercelAliasHost(input.target.providerProjectName),
    );

    const githubSecrets: VercelCiSecretNames = { ...secretNames };
    const automationBypassSecretName = await this.installAutomationBypassSecret(
      {
        githubAccessToken: input.githubAccessToken,
        owner,
        repo,
        target: input.target,
        vercelToken,
      },
    );
    if (automationBypassSecretName) {
      githubSecrets.automationBypassSecret = automationBypassSecretName;
    }

    if (input.target.ownershipMode === 'flowci_managed') {
      await this.makePreviewsPublic(
        input.target,
        vercelToken,
        `${owner}/${repo}`,
      );
    }

    return { githubSecrets, githubVariables: variableNames };
  }

  private async makePreviewsPublic(
    target: DeploymentTargetSummary,
    vercelToken: string,
    repoFullName: string,
  ): Promise<void> {
    try {
      const outcome = await this.vercelEnvClient.ensurePublicPreviews({
        token: vercelToken,
        targetId: target.providerProjectId,
        ...this.vercelTeamScope(target),
      });
      if (outcome === 'disabled') {
        this.logger.log(
          `Vercel Authentication turned off for ${target.providerProjectName} (${repoFullName}); its previews are public.`,
        );
      }
    } catch (error) {
      this.logger.warn(
        `Vercel Authentication was not turned off for ${repoFullName} (${target.slot}): ` +
          `${error instanceof Error ? error.message : String(error)}. ` +
          'QA Studio cannot show its previews until it is turned off under Settings > Deployment Protection.',
      );
    }
  }

  private async installAutomationBypassSecret(input: {
    githubAccessToken: string;
    owner: string;
    repo: string;
    target: DeploymentTargetSummary;
    vercelToken: string;
  }): Promise<string | null> {
    const secretName = vercelAutomationBypassSecretName(input.target.slot);
    try {
      const secret = await this.vercelEnvClient.ensureAutomationBypassSecret({
        token: input.vercelToken,
        targetId: input.target.providerProjectId,
        ...this.vercelTeamScope(input.target),
      });
      await this.githubService.setActionsSecretStrict(
        input.githubAccessToken,
        input.owner,
        input.repo,
        secretName,
        secret,
      );
      return secretName;
    } catch (error) {
      this.logger.warn(
        `Vercel automation bypass secret was not installed for ${input.owner}/${input.repo} ` +
          `(${input.target.slot}): ${error instanceof Error ? error.message : String(error)}. ` +
          'Playwright UI tests against a protected preview will need it granted by hand.',
      );
      return null;
    }
  }

  private vercelTeamScope(target: DeploymentTargetSummary): {
    vercelTeamId?: string;
    vercelTeamSlug?: string;
  } {
    const teamId = this.optionalMetadataString(
      target.providerMetadata,
      'vercelTeamId',
    );
    const teamSlug = this.optionalMetadataString(
      target.providerMetadata,
      'vercelTeamSlug',
    );
    return {
      ...(teamId ? { vercelTeamId: teamId } : {}),
      ...(teamSlug ? { vercelTeamSlug: teamSlug } : {}),
    };
  }

  private optionalMetadataString(
    metadata: Record<string, unknown>,
    key: string,
  ): string | null {
    const value = metadata[key];
    return typeof value === 'string' && value.trim() ? value.trim() : null;
  }

  vercelVariableNames(): VercelCiVariableNames {
    return { alias: VERCEL_ALIAS_VARIABLE };
  }

  vercelSecretNames(
    slot: EnvTargetSlot,
    environmentSlug?: string | null,
  ): VercelCiSecretNames {
    return vercelCiSecretNames(slot, environmentSlug);
  }

  private parseRepoFullName(repoFullName: string): [string, string] {
    const [owner, repo] = repoFullName.split('/');
    if (!owner || !repo) {
      throw new BadRequestException(
        `Invalid repoFullName '${repoFullName}'. Expected owner/repo.`,
      );
    }

    return [owner, repo];
  }

  private async resolveVercelToken(
    input: InstallVercelCiSecretsInput,
  ): Promise<string> {
    if (input.target.ownershipMode === 'flowci_managed') {
      const config = this.configService.getOrThrow<AppConfig>('app');
      const token = config.envProvisioning.flowciManaged.vercelToken.trim();
      if (!token) {
        throw new InternalServerErrorException(
          'ALPHACI_VERCEL_TOKEN is required for ALPHACI-managed Vercel deployments',
        );
      }

      return token;
    }

    if (!input.providerConnectionId) {
      throw new BadRequestException(
        'providerConnectionId is required for BYO Vercel deployment secrets',
      );
    }

    const connection =
      await this.providerConnectionsRepository.findActiveProviderConnection(
        input.providerConnectionId,
        input.userId,
      );
    if (!connection || connection.provider !== 'vercel') {
      throw new NotFoundException('Vercel provider connection not found');
    }

    return this.encryptionService.decrypt(connection.encryptedToken);
  }

  private requireProviderMetadataString(
    metadata: Record<string, unknown>,
    key: string,
  ): string {
    const value = metadata[key];
    if (typeof value !== 'string' || !value.trim()) {
      throw new BadRequestException(
        `Vercel provider metadata is missing ${key}`,
      );
    }

    return value.trim();
  }
}
