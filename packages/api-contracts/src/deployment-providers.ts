import type { LogFilterKey } from './deployment-logs.js';

export interface DeploymentProviderCapabilities {
  envVars: boolean;
  logs: boolean;
  deployHistory: boolean;
  teardown: boolean;
  managedMode: boolean;
  liveStatus: boolean;
  connectivity: 'direct' | 'indirect';
  enumerable: boolean;
  credentialCustody: 'platform' | 'external';
  envProvisioning?: boolean;
  previewDeployments?: boolean;
  logFilters?: readonly LogFilterKey[];
}

export interface DeploymentProviderFormField {
  key: string;
  label: string;
  required: boolean;
}

export interface DeploymentProviderFormSchema {
  fields: DeploymentProviderFormField[];
}

export type DeploymentProviderAvailability =
  | { enabled: true }
  | { enabled: false; reason: string };

export type DeploymentProviderSummary = {
  id: string;
  label: string;
  supportedSlots: string[];
  capabilities: DeploymentProviderCapabilities;
  configSchema: DeploymentProviderFormSchema;
  credentialSchema: DeploymentProviderFormSchema;
} & DeploymentProviderAvailability;

export interface DeploymentProvidersResponse {
  providers: DeploymentProviderSummary[];
}
