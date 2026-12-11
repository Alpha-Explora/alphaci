import type { CapabilitySet } from './capability-types.js';

export const CAPABILITY_RESOLVER = Symbol('CapabilityResolver');
export const DEPLOYMENT_CAPABILITY_RESOLVER = Symbol(
  'DeploymentCapabilityResolver',
);

export interface CompositionSubject {
  readonly tenantId?: string;
}

export interface CapabilityResolverPort {
  for(subject: CompositionSubject): CapabilitySet;
  deployment(): CapabilitySet;
}
