import type { DeploymentTargetSummary } from '../../core/deployments.types';

export interface ProviderCiSecretsInstallerInput {
  githubAccessToken: string;
  repoFullName: string;
  userId: string;
  providerConnectionId: string | null;
  target: DeploymentTargetSummary;
  environmentSlug?: string | null;
}

export interface ProviderCiSecretsInstallResult {
  githubSecrets: Record<string, string>;
  githubVariables?: Record<string, string>;
}

export interface ProviderCiSecretsInstaller {
  readonly provider: string;
  supports(target: DeploymentTargetSummary): boolean;
  installForTarget(
    input: ProviderCiSecretsInstallerInput,
  ): Promise<ProviderCiSecretsInstallResult>;
}

export const PROVIDER_CI_SECRETS_INSTALLERS = Symbol(
  'ProviderCiSecretsInstallers',
);

export const PROVIDER_CI_SECRETS_INSTALLER_REGISTRY = Symbol(
  'ProviderCiSecretsInstallerRegistry',
);

export interface ProviderCiSecretsInstallerRegistryPort {
  get(provider: string): ProviderCiSecretsInstaller | undefined;
}
