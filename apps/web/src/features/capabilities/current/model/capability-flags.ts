import type {
  CapabilitiesResponse,
  EnvOwnershipMode,
} from '@/shared/api/contracts';
import { PUBLIC_SITE_ENABLED } from '@/shared/composition/build-profile';

export type CapabilityViewFlags = {
  releaseGovernanceEnabled: boolean;
  managedHostDeliveryEnabled: boolean;
  envProvisioningEnabled: boolean;
  clientCompositionEnabled: boolean;
  deploymentOwnershipMode: EnvOwnershipMode;
  projectSyncSnapshotsEnabled: boolean;
  workflowSettingsPreviewEnabled: boolean;
  workflowUpdatePrEnabled: boolean;
  mobileBuildsEnabled: boolean;
  githubOrganizationsEnabled: boolean;
  instanceOverviewEnabled: boolean;
  projectTargetManagementEnabled: boolean;
  ciRunTrackingEnabled: boolean;
  deploymentHistoryEnabled: boolean;
  previewDeploymentsEnabled: boolean;
  driftDetectionEnabled: boolean;
  driftRepairEnabled: boolean;
  usageQuotasEnabled: boolean;
  workspacesEnabled: boolean;
  auditEventsEnabled: boolean;
  notificationsEnabled: boolean;
  publicSiteEnabled: boolean;
  hierarchyEnabled: boolean;
  hierarchyGithubSyncMode: 'stub' | 'live';
  qaChecklistsEnabled: boolean;
};

const DISABLED_CAPABILITY_FLAGS: CapabilityViewFlags = {
  releaseGovernanceEnabled: false,
  managedHostDeliveryEnabled: false,
  envProvisioningEnabled: false,
  clientCompositionEnabled: false,
  deploymentOwnershipMode: 'flowci_managed',
  projectSyncSnapshotsEnabled: false,
  workflowSettingsPreviewEnabled: false,
  workflowUpdatePrEnabled: false,
  mobileBuildsEnabled: false,
  githubOrganizationsEnabled: false,
  instanceOverviewEnabled: false,
  projectTargetManagementEnabled: false,
  ciRunTrackingEnabled: false,
  deploymentHistoryEnabled: false,
  previewDeploymentsEnabled: false,
  driftDetectionEnabled: false,
  driftRepairEnabled: false,
  usageQuotasEnabled: false,
  workspacesEnabled: false,
  auditEventsEnabled: false,
  notificationsEnabled: false,
  publicSiteEnabled: false,
  hierarchyEnabled: false,
  hierarchyGithubSyncMode: 'stub',
  qaChecklistsEnabled: false,
};

function ownershipMode(modes: EnvOwnershipMode[]): EnvOwnershipMode {
  return modes[0] === 'byo' ? 'byo' : 'flowci_managed';
}

export function capabilityViewFlags(
  capabilities: CapabilitiesResponse | null,
): CapabilityViewFlags {
  if (!capabilities) {
    return DISABLED_CAPABILITY_FLAGS;
  }
  return {
    envProvisioningEnabled: capabilities.envProvisioning.enabled,
    releaseGovernanceEnabled: capabilities.releaseGovernance.enabled,
    managedHostDeliveryEnabled: capabilities.managedHostDelivery.enabled,
    clientCompositionEnabled:
      capabilities.capabilityKeys.includes('runtime.client-composition') &&
      capabilities.clientComposition.enabled,
    deploymentOwnershipMode: ownershipMode(capabilities.envProvisioning.modes),
    projectSyncSnapshotsEnabled: capabilities.projectSyncSnapshots.enabled,
    workflowSettingsPreviewEnabled:
      capabilities.workflowSettingsPreview.enabled,
    workflowUpdatePrEnabled: capabilities.workflowUpdatePr.enabled,
    mobileBuildsEnabled: capabilities.mobileBuilds?.enabled ?? false,
    githubOrganizationsEnabled:
      capabilities.githubOrganizations?.enabled ?? false,
    instanceOverviewEnabled: capabilities.instanceOverview?.enabled ?? false,
    projectTargetManagementEnabled:
      capabilities.projectTargetManagement.enabled,
    ciRunTrackingEnabled: capabilities.ciRunTracking.enabled,
    deploymentHistoryEnabled: capabilities.deploymentHistory.enabled,
    previewDeploymentsEnabled: capabilities.previewDeployments.enabled,
    driftDetectionEnabled: capabilities.driftDetection.enabled,
    driftRepairEnabled: capabilities.driftRepair.enabled,
    usageQuotasEnabled: capabilities.usageQuotas.enabled,
    workspacesEnabled: capabilities.workspaces.enabled,
    auditEventsEnabled: capabilities.auditEvents.enabled,
    notificationsEnabled: capabilities.notifications.enabled,
    publicSiteEnabled: PUBLIC_SITE_ENABLED,
    hierarchyEnabled: capabilities.hierarchy.enabled,
    hierarchyGithubSyncMode: capabilities.hierarchy.githubSyncMode,
    qaChecklistsEnabled: capabilities.qaChecklists.enabled,
  };
}

export type CapabilityAvailability = 'pending' | 'enabled' | 'disabled';

export function capabilityAvailability(
  status: 'loading' | 'ready' | 'error',
  enabled: boolean,
): CapabilityAvailability {
  if (status === 'loading') return 'pending';
  return enabled ? 'enabled' : 'disabled';
}
