import type {
  DeploymentOwnershipMode,
  RenderEnvironmentName,
} from './deployment-provisioning.js';
import type { DeploymentProvider } from './deployments.js';

/**
 * What this deployment can do: GET /capabilities returns CapabilitiesResponse.
 *
 * Capability keys and editions are `@alphaci/capability-catalog`'s, which this
 * package does not depend on: each app passes the catalog's `CapabilityKey`
 * and `Edition` as `Key` and `Edition`.
 */

/** One capability's switch. `options` (ADR-0024) is present only while it is enabled. */
export interface CapabilityToggle {
  enabled: boolean;
  options?: Readonly<Record<string, string>>;
}

/** The Enterprise client composition the backend resolved, if any. */
export interface ClientCompositionInfo<
  Key extends string = string,
  Edition extends string = string,
> extends CapabilityToggle {
  clientId: string | null;
  displayName: string | null;
  edition: Edition | null;
  disabledCapabilities: Key[];
}

export interface CapabilitiesResponse<
  Key extends string = string,
  Edition extends string = string,
> {
  /** The edition the composition resolver selected. */
  edition: Edition;
  /** The enabled capability keys, in order, after composition narrowing. */
  capabilityKeys: Key[];
  clientComposition: ClientCompositionInfo<Key, Edition>;
  envProvisioning: CapabilityToggle & {
    /** Empty while env provisioning is off. */
    providers: DeploymentProvider[];
    environments: RenderEnvironmentName[];
    /** The single ownership mode this deployment supports. */
    modes: DeploymentOwnershipMode[];
  };
  managedHostDelivery: { enabled: boolean };
  releaseGovernance: { enabled: boolean };
  projectSyncSnapshots: CapabilityToggle & {
    liveGithubEnabled: boolean;
    liveProvidersEnabled: boolean;
    mode: 'local_snapshot';
  };
  workflowSettingsPreview: CapabilityToggle;
  workflowUpdatePr: CapabilityToggle;
  /** The team's QA checklists and the project Checklists tab. */
  qaChecklists: CapabilityToggle;
  projectTargetManagement: CapabilityToggle;
  ciRunTracking: CapabilityToggle & {
    liveGithubEnabled: boolean;
    mode: 'local_mock';
  };
  deploymentHistory: CapabilityToggle & {
    liveProvidersEnabled: boolean;
    mode: 'local_mock';
  };
  previewDeployments: CapabilityToggle & {
    /** Providers that report a preview lane. */
    providers: DeploymentProvider[];
  };
  driftDetection: CapabilityToggle & {
    liveProviderChecksEnabled: boolean;
    mode: 'local_snapshot';
  };
  driftRepair: CapabilityToggle & {
    liveRepairEnabled: boolean;
    mode: 'local_safe';
  };
  usageQuotas: CapabilityToggle;
  workspaces: CapabilityToggle;
  auditEvents: CapabilityToggle;
  notifications: CapabilityToggle;
  /** Teams, systems, Projects, repositories and assignments. */
  hierarchy: CapabilityToggle & {
    /** HIERARCHY_GITHUB_SYNC_MODE. */
    githubSyncMode: 'stub' | 'live';
  };
}
