import type { ClientPolicySource } from '#kernel/composition/client-policy.port.js';
import type { ClientCapabilityPolicy } from '#kernel/composition/client-policy.types.js';

export class NullClientPolicySource implements ClientPolicySource {
  deployment(): ClientCapabilityPolicy | null {
    return null;
  }
}

export class SingleClientPolicySource implements ClientPolicySource {
  constructor(private readonly policy: ClientCapabilityPolicy) {}

  deployment(): ClientCapabilityPolicy {
    return this.policy;
  }
}
