import type { CapabilityManifest } from './capability-types.js';

export const CAPABILITY_MANIFEST_SOURCE = Symbol('CapabilityManifestSource');

export interface CapabilityManifestSource {
  deployment(): CapabilityManifest;
}
