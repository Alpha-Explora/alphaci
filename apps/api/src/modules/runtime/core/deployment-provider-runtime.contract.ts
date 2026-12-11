import type { EnvProvider } from '../core/deployments.types';
import type { RuntimeEnvProviderClient } from '../application/ports/runtime-env-provider.client';

export interface DeploymentProvider extends RuntimeEnvProviderClient {
  readonly provider: EnvProvider;
}

export const DEPLOYMENT_PROVIDER_OPERATIONS = [
  'validateConnection',
  'listTargets',
  'createTarget',
  'upsertEnvironmentVariables',
  'deleteEnvironmentVariable',
  'getTargetStatus',
  'deleteTarget',
] as const;
