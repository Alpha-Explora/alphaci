import type { CompositionSubject } from '#kernel/composition/capability-resolver.port.js';
import type { ClientPolicySource } from '#kernel/composition/client-policy.port.js';
import type { ClientCapabilityPolicy } from '#kernel/composition/client-policy.types.js';

export class NullClientPolicySource implements ClientPolicySource {
  deployment(): ClientCapabilityPolicy | null {
    return null;
  }

  for(subject: CompositionSubject): ClientCapabilityPolicy | null {
    void subject;
    return null;
  }
}

export class SingleClientPolicySource implements ClientPolicySource {
  constructor(private readonly policy: ClientCapabilityPolicy) {}

  deployment(): ClientCapabilityPolicy {
    return this.policy;
  }

  for(subject: CompositionSubject): ClientCapabilityPolicy {
    void subject;
    return this.policy;
  }
}
