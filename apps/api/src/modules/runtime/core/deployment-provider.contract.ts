import type {
  DeploymentProviderAvailability,
  DeploymentProviderCapabilities,
  DeploymentProviderFormField,
  DeploymentProviderFormSchema,
  RenderServiceType,
} from '@alphaci/api-contracts';
import type { DeploymentProviderPolicy } from '../domain/deployment-provider.policy';
import type { DeploymentProviderId } from './deployment-provider-id';

export type { DeploymentProviderId } from './deployment-provider-id';

export type ProviderCapabilities = DeploymentProviderCapabilities;

export type ProviderFormField = DeploymentProviderFormField;
export type ProviderFormSchema = DeploymentProviderFormSchema;

export interface DeploymentProviderPresentationTarget {
  providerProjectId: string;
  providerProjectName: string;
  providerMetadata: Record<string, unknown>;
  branchName?: string | null;
}

export interface DeploymentProviderPresentation {
  publicUrl(
    target: DeploymentProviderPresentationTarget,
    lane?: 'production' | 'preview',
  ): string | null;
  dashboardUrl(target: DeploymentProviderPresentationTarget): string | null;
  consoleUrl(target: DeploymentProviderPresentationTarget): string | null;
}

export interface DeploymentProviderConnectionPreparationInput {
  token: string;
  config: Record<string, unknown>;
  account: { id: string; metadata?: Record<string, unknown> };
  client: {
    validateTeamAccess?: (
      token: string,
      teamId: string,
    ) => Promise<{ id: string; slug?: string; name?: string }>;
  };
}

export interface DeploymentTargetDefaultsPort {
  resolveDefaults(input: {
    ownershipMode: 'byo' | 'flowci_managed';
    serviceType?:
      | 'web_service'
      | 'private_service'
      | 'background_worker'
      | 'cron_job'
      | null
      | undefined;
    instanceType?: string | null | undefined;
    region?: string | null | undefined;
  }): {
    serviceType: RenderServiceType;
    instanceType: string;
    region: string;
  };
}

export const DEPLOYMENT_TARGET_DEFAULTS = Symbol('DeploymentTargetDefaults');

export interface DeploymentProvider {
  readonly id: DeploymentProviderId;
  readonly label: string;
  readonly supportedSlots: readonly string[];
  readonly capabilities: ProviderCapabilities;
  readonly configSchema: ProviderFormSchema;
  readonly credentialSchema: ProviderFormSchema;
  readonly policy?: DeploymentProviderPolicy;
  readonly presentation?: DeploymentProviderPresentation;
  readonly slotViolationMessage?: (slot: string) => string;
  prepareConnection?(
    input: DeploymentProviderConnectionPreparationInput,
  ): Promise<Record<string, unknown>>;
  isEnabled(): DeploymentProviderAvailability;
  validateConfig(config: Record<string, unknown>): void;
}
