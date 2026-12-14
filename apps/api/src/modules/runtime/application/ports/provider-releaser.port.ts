import type { DeploymentTargetSummary } from '../../core/deployments.types';

export type ProviderReleaseStatus =
  'pending' | 'in_progress' | 'live' | 'failed';

export interface ProviderReleaseRequest {
  target: DeploymentTargetSummary;
  branch: string;
  commitSha: string;
  artifact?: string | undefined;
}

export interface ProviderReleaseHandle {
  providerReleaseId: string;
  status: ProviderReleaseStatus;
  serviceUrl?: string | null;
  message?: string | null;
  providerMetadataUpdates?: Record<string, unknown>;
}

export interface ProviderReleaser {
  readonly provider: string;
  supports(target: DeploymentTargetSummary): boolean;
  start(request: ProviderReleaseRequest): Promise<ProviderReleaseHandle>;
  check(input: {
    target: DeploymentTargetSummary;
    providerReleaseId: string;
  }): Promise<ProviderReleaseHandle>;
}

export const PROVIDER_RELEASERS = Symbol('ProviderReleasers');

export const PROVIDER_RELEASER_REGISTRY = Symbol('ProviderReleaserRegistry');

export interface ProviderReleaserRegistryPort {
  get(provider: string): ProviderReleaser | undefined;
}
