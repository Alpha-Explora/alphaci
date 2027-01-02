import type {
  DeploymentOwnershipMode,
  RenderEnvironmentName,
} from './deployment-provisioning.js';
import type { DeploymentProvider } from './deployments.js';

export interface CapabilityToggle {
  enabled: boolean;
  options?: Readonly<Record<string, string>>;
}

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
  edition: Edition;
  capabilityKeys: Key[];
  clientComposition: ClientCompositionInfo<Key, Edition>;
  envProvisioning: CapabilityToggle & {
    providers: DeploymentProvider[];
    environments: RenderEnvironmentName[];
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
  mobileBuilds: CapabilityToggle;
  githubOrganizations: CapabilityToggle;
  instanceOverview: CapabilityToggle;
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
  hierarchy: CapabilityToggle & {
    githubSyncMode: 'stub' | 'live';
  };
}
