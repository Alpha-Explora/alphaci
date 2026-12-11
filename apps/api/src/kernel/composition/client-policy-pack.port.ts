import type { AppConfig } from '#kernel/config/app.config.js';
import type { BuildProfile, Edition } from './capability-types.js';
import type { ClientPolicySource } from './client-policy.port.js';

export interface ClientPolicyPack {
  readonly edition: Edition;
  createSource(composition: AppConfig['composition']): ClientPolicySource;
}

export const CLIENT_POLICY_PACK_LOADER = Symbol('ClientPolicyPackLoader');

export type ClientPolicyPackLoader = (
  profile: BuildProfile,
) => Promise<ClientPolicyPack | null>;
