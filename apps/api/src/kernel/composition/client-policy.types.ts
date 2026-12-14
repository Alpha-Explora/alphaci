import type { CapabilityKey, Edition } from './capability-types.js';

export interface ClientCapabilityPolicy {
  readonly clientId: string;
  readonly displayName: string;
  readonly edition: Edition;
  readonly disabledCapabilities: readonly CapabilityKey[];
}

export type ClientPolicyRegistry = Readonly<
  Record<string, ClientCapabilityPolicy>
>;
