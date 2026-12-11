import type { DeploymentProvider } from './deployments.js';

export interface DomainVerificationChallenge {
  type: string;
  domain: string;
  value: string;
  reason: string;
}

export interface CustomDomain {
  id: string;
  projectId: string;
  deploymentTargetId: string;
  provider: DeploymentProvider;
  hostname: string;
  apexDomain: string | null;
  gitBranch: string | null;
  verified: boolean;
  verification: DomainVerificationChallenge[];
  misconfigured: boolean | null;
  lastCheckedAt: string | null;
  lastErrorSafeMessage: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface AddCustomDomainRequest {
  deploymentTargetId: string;
  hostname: string;
  gitBranch?: string | null;
}

export interface RemoveCustomDomainResponse {
  removed: true;
  hostname: string;
  providerError: string | null;
}
