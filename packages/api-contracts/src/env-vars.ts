import type { DeploymentProvider } from './deployments.js';

export type EnvLane = 'production' | 'preview';

export interface EnvVarScope {
  lane: EnvLane;
  gitBranch: string | null;
}

export type EnvVarProvisionStatus = 'provisioned' | 'failed';

export interface EnvVarInput {
  key: string;
  value: string;
}

export interface EnvVarMetadata {
  id: string;
  projectId: string;
  deploymentTargetId: string;
  lane: EnvLane;
  gitBranch: string | null;
  key: string;
  provider: DeploymentProvider;
  valueStored: false;
  lastProvisionedAt: string;
  lastProvisionedBy: string;
  status: EnvVarProvisionStatus;
  errorSummary: string | null;
  removedAt?: string | null;
}

export interface ProvisionEnvVarsRequest {
  deploymentTargetId: string;
  lane: EnvLane;
  gitBranch?: string | null;
  vars: EnvVarInput[];
}

export interface ProvisionEnvVarsResponse {
  provisioned: Array<{ key: string; status: 'provisioned' }>;
  failed: Array<{ key: string; status: 'failed'; errorSummary: string }>;
}

export interface ValidateEnvVarsRequest {
  deploymentTargetId: string;
  lane: EnvLane;
  gitBranch?: string | null;
  text: string;
}

export interface ValidateEnvVarsResponse {
  keyCount: number;
  keys: string[];
  duplicates: string[];
  invalidKeys: string[];
  warnings: Array<{ code: string; message: string }>;
}

export interface DeleteEnvVarMetadataResponse {
  removed: true;
  key: string;
}
