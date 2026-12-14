import type { CompositionSubject } from './capability-resolver.port.js';
import type { CapabilityManifest } from './capability-types.js';

export const CAPABILITY_MANIFEST_SOURCE = Symbol('CapabilityManifestSource');

export interface CapabilityManifestSource {
  deployment(): CapabilityManifest;
  for(subject: CompositionSubject): CapabilityManifest;
}
