import { BadRequestException, Injectable } from '@nestjs/common';

import type {
  DeploymentTargetSummary,
  EnvTargetSlot,
} from '../../../core/deployments.types';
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
import { RENDER_SERVICE_BRANCHES, renderBranchFor } from './render-conventions';

export interface RenderCiSecretNames {
  [key: string]: string;
  healthcheckUrl: string;
}

@Injectable()
export class RenderCiSecretsService implements ProviderCiSecretsInstaller {
  readonly provider = 'render';

  constructor(
    @Inject(GITHUB_ACTIONS_SECRETS)
    private readonly githubService: GithubActionsSecretsPort,
  ) {}

  supports(target: DeploymentTargetSummary): boolean {
    return (
      target.provider === this.provider &&
      ['render_image_pushed', 'render_existing_service'].includes(
        target.deploymentStrategy,
      )
    );
  }

  async installForTarget(
    input: ProviderCiSecretsInstallerInput,
  ): Promise<ProviderCiSecretsInstallResult> {
    if (!this.supports(input.target)) {
      return {
        githubSecrets: this.renderSecretNames(
          input.target.slot,
          input.target.branchName,
        ),
      };
    }

    const [owner, repo] = this.parseRepoFullName(input.repoFullName);
    const secretNames = this.renderSecretNames(
      input.target.slot,
      input.target.branchName,
    );

    const healthcheckUrl = this.resolveRenderHealthcheckUrl(input.target);
    if (healthcheckUrl) {
      await this.githubService.setActionsSecretStrict(
        input.githubAccessToken,
        owner,
        repo,
        secretNames.healthcheckUrl,
        healthcheckUrl,
      );
      await this.githubService.setActionsVariableStrict(
        input.githubAccessToken,
        owner,
        repo,
        secretNames.healthcheckUrl,
        healthcheckUrl,
      );
    }

    return { githubSecrets: secretNames, githubVariables: secretNames };
  }

  renderSecretNames(
    slot: EnvTargetSlot,
    branchName: string | null | undefined = RENDER_SERVICE_BRANCHES[0],
  ): RenderCiSecretNames {
    const branch = renderBranchFor(branchName);
    return {
      healthcheckUrl: `RENDER_HEALTHCHECK_URL_${branch.toUpperCase()}`,
    };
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

  private providerMetadataString(
    metadata: Record<string, unknown>,
    key: string,
  ): string | null {
    const value = metadata[key];
    return typeof value === 'string' && value.trim() ? value.trim() : null;
  }

  private resolveRenderHealthcheckUrl(
    target: DeploymentTargetSummary,
  ): string | null {
    return (
      this.providerMetadataString(
        target.providerMetadata,
        'renderServiceUrl',
      ) ??
      this.providerMetadataString(target.providerMetadata, 'serviceUrl') ??
      this.providerMetadataString(target.providerMetadata, 'url')
    );
  }
}
