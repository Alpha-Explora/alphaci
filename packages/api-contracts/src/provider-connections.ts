import type { DeploymentProvider } from './deployments.js';

/**
 * Hosting provider accounts connected to ALPHACI.
 *
 * GET /provider-connections returns ProviderConnection[], POST one
 * ProviderConnection and DELETE /provider-connections/:id
 * RevokeProviderConnectionResponse. POST takes CreateProviderConnectionRequest;
 * the token is checked with the provider and never returned.
 */

export type ProviderConnectionStatus = 'active' | 'revoked' | 'failed';

export interface ProviderConnection {
  id: string;
  provider: DeploymentProvider;
  label: string;
  tokenLastFour: string;
  status: ProviderConnectionStatus;
  metadata: Record<string, unknown>;
  createdAt: string;
  updatedAt: string;
  lastUsedAt: string | null;
}

export interface RevokeProviderConnectionResponse {
  revoked: boolean;
}

export interface CreateProviderConnectionRequest {
  provider: DeploymentProvider;
  label: string;
  token: string;
  vercelTeamId?: string;
  vercelTeamSlug?: string;
}
