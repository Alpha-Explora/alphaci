import type { SubscriptionPlan } from '#kernel/auth/session-user.interface';
import type {
  DeploymentMode,
  StorageDriver,
} from '#kernel/config/deployment-mode';
import type {
  BuildProfile,
  Edition,
} from '#kernel/composition/capability-types';
import type { CapabilityOptionValues } from '#kernel/composition/capability-options';

export type GithubTeamRoleSyncMode = 'off' | 'seed' | 'enforce';

export interface AppConfig {
  frontendUrl: string;
  trustProxyHops: number;
  auth: {
    devQuickLoginEnabled: boolean;
  };
  composition: {
    edition: Edition;
    profile: BuildProfile;
    client: {
      id: string | null;
      configPath: string | null;
      enabled: boolean;
    };
    options: CapabilityOptionValues;
  };
  github: {
    clientId: string;
    clientSecret: string;
    callbackUrl: string;
    scope: string;
    appId: string;
    appSlug: string;
    appPrivateKey: string;
    appWebhookSecret: string;
    internalOrg: string;
    enforcedOrg: string;
    teamRoleSync: GithubTeamRoleSyncMode;
    leadTeamSlug: string;
    developerTeamSlug: string;
    qaTeamSlug: string;
    teamRoleReconcileIntervalMs: number;
  };
  templates: {
    repoPath: string;
    workflowDir: string;
    centralWorkflowRepo: string;
  };
  subscription: {
    gateEnabled: boolean;
    mockEnabled: boolean;
    defaultPlan: SubscriptionPlan;
    seededPlans: Record<string, SubscriptionPlan>;
    proMonthlyPricePhp: number;
  };
  envProvisioning: {
    enabled: boolean;
    ownershipMode: 'byo' | 'flowci_managed';
    encryptionKey: string;
    flowciManaged: {
      renderToken: string;
      renderOwnerId: string | null;
      renderDefaultRegion?: string;
      renderDefaultInstanceType?: string;
      renderAllowedInstanceTypes?: string[];
      renderAllowPaidManaged?: boolean;
      renderManagedMaxServicesPerUser?: number;
      renderManagedFleetMax?: number;
      vercelManagedFleetMax?: number;
      renderBootstrapImage?: string;
      renderRegistryCredentialId?: string | null;
      renderRegistryUsername?: string | null;
      renderRegistryToken?: string | null;
      vercelToken: string;
      vercelTeamId: string | null;
      vercelTeamSlug: string | null;
      sonarToken: string;
      sonarOrganization: string;
    };
  };
  gcpDeployments: {
    enabled: boolean;
    sharedProjectId: string;
    region: string;
    artifactRegistryRepository: string;
    workloadIdentityProvider: string;
    deployerServiceAccount: string;
    dedicatedProjectsEnabled: boolean;
  };
  projectSyncSnapshots: {
    enabled: boolean;
    liveGithubEnabled: boolean;
    liveProvidersEnabled: boolean;
  };
  workflowSettingsPreview: {
    enabled: boolean;
  };
  mobileBuilds: {
    enabled: boolean;
  };
  githubOrganizations: {
    enabled: boolean;
  };
  instanceOverview: {
    enabled: boolean;
  };
  workflowUpdatePr: {
    enabled: boolean;
  };
  projectTargetManagement: {
    enabled: boolean;
  };
  qaChecklists: {
    enabled: boolean;
  };
  releaseGovernance: {
    enabled: boolean;
  };
  managedHostDelivery: {
    enabled: boolean;
  };
  ciRunTracking: {
    enabled: boolean;
    liveGithubEnabled: boolean;
  };
  deploymentHistory: {
    enabled: boolean;
    liveProvidersEnabled: boolean;
  };
  previewDeployments: {
    enabled: boolean;
  };
  driftDetection: {
    enabled: boolean;
  };
  driftRepair: {
    enabled: boolean;
    liveRepairEnabled: boolean;
  };
  driftLiveChecks: {
    enabled: boolean;
  };
  usageQuotas: {
    enabled: boolean;
  };
  workspaces: {
    enabled: boolean;
  };
  auditEvents: {
    enabled: boolean;
  };
  notifications: {
    enabled: boolean;
  };
  database: {
    url: string | undefined;
    caCert?: string;
  };
  deploymentMode: DeploymentMode;
  storage: {
    driver: StorageDriver;
  };
  session: {
    secret: string;
    name: string;
    maxAgeMs: number;
    secure: boolean;
    storeDriver: 'postgres' | 'memory';
    sameSite: 'lax' | 'strict' | 'none';
    cookieDomain?: string;
  };
  archivedAccountRetentionDays: number;
  directory: {
    source: 'github_org' | 'accounts';
    organization: string;
  };
  hierarchy: {
    enabled: boolean;
    githubSyncMode: 'stub' | 'live';
    encryptionKeyEnvVar: string;
    maxSyncRetries: number;
    syncPollIntervalMs: number;
  };
}
