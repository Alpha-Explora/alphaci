import type { CompositionSubject } from './capability-resolver.port.js';
import type { ClientCapabilityPolicy } from './client-policy.types.js';

export const CLIENT_POLICY_SOURCE = Symbol('ClientPolicySource');

export interface ClientPolicySource {
  deployment(): ClientCapabilityPolicy | null;
  for(subject: CompositionSubject): ClientCapabilityPolicy | null;
}
