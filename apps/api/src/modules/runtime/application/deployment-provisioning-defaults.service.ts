import { Injectable } from '@nestjs/common';

import {
  DEFAULT_BACKEND_PROVIDER_ID,
  DEFAULT_FRONTEND_PROVIDER_ID,
} from '../core/deployment-provider.defaults';
import { DeploymentProviderPolicyRegistry } from '../domain/deployment-provider.policy';
import type { DeploymentProvisioningTarget } from '../core/deployment-provisioning.contract';
import type { DeploymentDefaultRole } from '#kernel/ports/deployment-runtime.port';
import type { DeploymentProvisioningDefaultsPort } from '../core/deployment-provisioning.defaults';

@Injectable()
export class DeploymentProvisioningDefaultsService implements DeploymentProvisioningDefaultsPort {
  constructor(
    private readonly providerPolicies: DeploymentProviderPolicyRegistry,
  ) {}

  resolveDefaultCreateTarget(input: {
    role: DeploymentDefaultRole;
    serviceName: string;
    repoName: string;
    servicePath?: string | undefined;
  }): DeploymentProvisioningTarget | undefined {
    const providerId =
      input.role === 'frontend'
        ? DEFAULT_FRONTEND_PROVIDER_ID
        : DEFAULT_BACKEND_PROVIDER_ID;
    const policy = this.providerPolicies.get(providerId);

    return policy.provisioning?.resolveDefaultCreateTarget?.({
      serviceName: input.serviceName,
      repoName: input.repoName,
      ...(input.servicePath === undefined
        ? {}
        : { servicePath: input.servicePath }),
    });
  }
}
