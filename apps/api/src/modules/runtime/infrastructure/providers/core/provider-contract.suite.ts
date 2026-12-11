import type { DeploymentProvider } from '../../../core/deployment-provider-runtime.contract';
import type { RuntimeEnvProviderClient } from '../../../application/ports/runtime-env-provider.client';

export function assertDeploymentProviderContract(
  provider: DeploymentProvider,
): void {
  assertStructuralContract(provider);
  assertProviderIdIsValid(provider);
}

function assertStructuralContract(provider: RuntimeEnvProviderClient): void {
  if (typeof provider.provider !== 'string') {
    throw new Error('Provider must have a string provider id');
  }

  const requiredOperations = [
    'validateConnection',
    'listTargets',
    'createTarget',
    'upsertEnvironmentVariables',
    'deleteEnvironmentVariable',
    'getTargetStatus',
    'deleteTarget',
  ] as const;

  for (const operation of requiredOperations) {
    if (typeof provider[operation] !== 'function') {
      throw new Error(
        `Provider ${provider.provider} does not implement required operation: ${operation}`,
      );
    }
  }

  const optionalOperations = [
    'getDeployHistory',
    'getLogs',
    'queryLogs',
  ] as const;
  for (const operation of optionalOperations) {
    if (
      provider[operation] !== undefined &&
      typeof provider[operation] !== 'function'
    ) {
      throw new Error(
        `Provider ${provider.provider} has non-function optional operation: ${operation}`,
      );
    }
  }
}

function assertProviderIdIsValid(provider: RuntimeEnvProviderClient): void {
  if (!provider.provider.trim()) {
    throw new Error('Deployment provider id must be a non-empty string');
  }
}
