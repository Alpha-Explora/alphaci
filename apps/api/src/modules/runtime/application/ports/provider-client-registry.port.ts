import type { EnvProvider } from '../../core/deployments.types';
import type { RuntimeEnvProviderClient } from './runtime-env-provider.client';

export interface ProviderClientRegistryPort {
  getClient(provider: EnvProvider): RuntimeEnvProviderClient;
}

export const PROVIDER_CLIENT_REGISTRY = Symbol('ProviderClientRegistry');
