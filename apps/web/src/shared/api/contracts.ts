import type {
  AppRole,
  CapabilitiesResponse as ApiCapabilitiesResponse,
  ClientCompositionInfo as ApiClientCompositionInfo,
  CreateDeploymentTargetRequest as ApiCreateDeploymentTargetRequest,
  CreateProjectRequest as ApiCreateProjectRequest,
  CreateProjectResponse,
  CreateProviderConnectionRequest as ApiCreateProviderConnectionRequest,
  DeploymentOwnershipMode,
  DeploymentProvisioningRequest as ApiDeploymentProvisioningRequest,
  DeploymentProvisioningResult,
  DeploymentProvisioningTarget,
  DeploymentProvisioningVariableGroup as ApiDeploymentProvisioningVariableGroup,
  DeploymentSlot,
  DeploymentTarget as LinkedDeploymentTarget,
  DeploymentTargetSummary,
  ProjectOptionKey,
  RenderEnvironmentName,
  SetupProjectRequest as ApiSetupProjectRequest,
  WorkflowFileMetadata,
} from '@alphaci/api-contracts';
import type {
  CapabilityKey,
  Edition as CapabilityEdition,
} from '@alphaci/capability-catalog';

/*
 * The session (GET /auth/me) and the caller's plan, from
 * @alphaci/api-contracts. Without a session /auth/me answers 401.
 */
export type {
  AppRole,
  AppRoleSource,
  AuthMeResponse,
  PlatformRole,
  SessionUser,
  SubscriptionInfo,
  SubscriptionPlan,
  SubscriptionProvider,
  SubscriptionResponse,
  SubscriptionStatus,
} from '@alphaci/api-contracts';

/**
 * The providers this app offers when the user chooses one: in the
 * create-project studio, when attaching hosting, and when connecting a
 * provider account.
 *
 * Web-only, not a wire type. The API treats providers as plugins and sends any
 * provider id as an open string (`DeploymentProvider`), so a response field
 * that names a provider uses that and needs a fallback label for an id this
 * list does not know.
 */
export type CreatableEnvProvider = 'render' | 'vercel';
/**
 * Providers a deployment target can name. On-prem hosts are attached to
 * environments, not chosen in the create-project studio, so they extend the
 * provisioning providers here only.
 */
export type DeploymentTargetProvider = CreatableEnvProvider | 'onprem-compose';
/**
 * Render's own environment naming on a deployment target. NOT the env-var lane
 * — that is EnvLane. The two used to be one type, which made a Render service
 * name and an environment-variable scope move together.
 */
export type EnvEnvironment = RenderEnvironmentName;
/** Whose provider account hosts a target; the API calls it DeploymentOwnershipMode. */
export type EnvOwnershipMode = DeploymentOwnershipMode;
/** The role a deployment target fills; the API calls it DeploymentSlot. */
export type EnvTargetSlot = DeploymentSlot;

/*
 * What the create-project studio sends: the API's provisioning request, with
 * each provider limited to the ones this app offers. Each extends the API type
 * with a narrower field, so every value is still one the API accepts.
 */
export interface DeploymentProvisioningTargetRequest extends Omit<
  DeploymentProvisioningTarget,
  'provider'
> {
  provider: CreatableEnvProvider;
}

export interface DeploymentProvisioningVariableGroup extends Omit<
  ApiDeploymentProvisioningVariableGroup,
  'provider'
> {
  provider: CreatableEnvProvider;
}

export interface DeploymentProvisioningRequest extends Omit<
  ApiDeploymentProvisioningRequest,
  'targets' | 'variableGroups'
> {
  variableGroups?: DeploymentProvisioningVariableGroup[];
  targets: DeploymentProvisioningTargetRequest[];
}

/*
 * Creation-time hosting (POST /projects `deploymentProvisioning`) and the
 * Render vocabulary on a target, from @alphaci/api-contracts. DeploymentStrategy
 * is an open string: provider plugins own their strategy ids.
 */
export type {
  DeploymentProvisioningEnvSet,
  DeploymentProvisioningResult,
  DeploymentProvisioningTargetResult,
  DeploymentStrategy,
  RenderDeployMethod,
  RenderRuntime,
  RenderServiceType,
  ServiceRuntimeContract,
} from '@alphaci/api-contracts';

/**
 * User-facing labels for the global role: the product's persona names
 * (Admin, Product owner, QA Team, Developer). They are not the GitHub team
 * names that drive the role (`team-lead` / `qa-team` / `developers`): users
 * never see GitHub, so the label says what the role does in ALPHACI.
 */
export const APP_ROLE_BADGE_LABELS: Record<AppRole, string> = {
  admin: 'Admin',
  lead: 'Product owner',
  qa: 'QA Team',
  member: 'Developer',
};

/*
 * What this deployment can do (GET /capabilities), from @alphaci/api-contracts,
 * with the capability catalog's keys and editions.
 */
export type ClientCompositionInfo = ApiClientCompositionInfo<
  CapabilityKey,
  CapabilityEdition
>;
type ApiCapabilities = ApiCapabilitiesResponse<
  CapabilityKey,
  CapabilityEdition
>;
/** Blocks an older API did not send; capability-flags reads their absence. */
type LegacyOptionalCapability =
  'releaseGovernance' | 'managedHostDelivery' | 'qaChecklists';
export type CapabilitiesResponse = Omit<
  ApiCapabilities,
  LegacyOptionalCapability
> &
  Partial<Pick<ApiCapabilities, LegacyOptionalCapability>>;

/*
 * Provider connections, workflow generation and history, the GitHub App and
 * its installations, repository creation and a pending archived account, from
 * @alphaci/api-contracts.
 */
export type {
  CreateGithubRepoResponse,
  GenerateWorkflowResponse,
  GithubAppInstallUrlResponse,
  GithubInstallationAccount,
  GithubInstallationAccountsResponse,
  LinkedGitHubRepo,
  LinkedGitHubReposResponse,
  LinkGithubInstallationResponse,
  PendingAccountResponse,
  PendingArchivedAccount,
  ProviderConnection,
  ProviderConnectionStatus,
  RevokeProviderConnectionResponse,
  WorkflowHistoryResponse,
} from '@alphaci/api-contracts';

/** POST /provider-connections, offering only this app's providers. */
export interface CreateProviderConnectionRequest extends Omit<
  ApiCreateProviderConnectionRequest,
  'provider'
> {
  provider: CreatableEnvProvider;
}

/*
 * A project's deployment targets and the actions on one, from
 * @alphaci/api-contracts. The list and the environment lookup return a target
 * with its links (LinkedDeploymentTarget); the overview, create, update and
 * sync return the DeploymentTargetSummary, without them.
 */

/**
 * A target as this app holds it: whichever response it came from, so its
 * links may be missing. providerPublicUrl falls back when they are.
 */
export type DeploymentTarget = DeploymentTargetSummary &
  Partial<Pick<LinkedDeploymentTarget, 'publicUrl' | 'dashboardUrl'>>;

export type {
  DeploymentRollbackHold,
  DeploymentTarget as LinkedDeploymentTarget,
  DeploymentTargetActionsResponse,
  DeploymentTargetStatus,
  DeploymentTargetSyncResponse,
  DetachDeploymentTargetResponse,
  ReinstallDeploymentSecretsResponse,
  ResumeDeploymentTargetDeploysResponse,
  RollbackDeploymentTargetResponse,
} from '@alphaci/api-contracts';

/*
 * A deployment target's logs and the stream of them, from
 * @alphaci/api-contracts. The deployment-logs feature reads them through its
 * tolerant normaliser.
 */
export type {
  DeploymentLogLine,
  DeploymentLogsResponse,
  DeploymentLogsSource,
  DeploymentLogStreamEvent,
  DeploymentLogsWindow,
  LegacyDeploymentLogStreamEvent,
  LogDirection,
  LogFilterKey,
  LogLevel,
  LogLineType,
} from '@alphaci/api-contracts';

/** POST .../deployment-targets, naming only a provider this app offers. */
export interface CreateDeploymentTargetRequest extends Omit<
  ApiCreateDeploymentTargetRequest,
  'provider'
> {
  provider: DeploymentTargetProvider;
}

/*
 * Request bodies the app sends as the API defines them, from
 * @alphaci/api-contracts.
 */
export type {
  AddProjectEnvironmentRequest,
  CreateGithubRepoRequest,
  CreateProjectEnvironmentRequest,
  DetachDeploymentTargetRequest,
  DiscoverExistingRepoRequest,
  DisconnectProjectRequest,
  GenerateWorkflowRequest,
  MicroserviceSlotConfig,
  MicroservicesConfig,
  SetupExistingRepoPrRequest,
  UpdateDeploymentTargetRequest,
  WorkflowEnhancement,
} from '@alphaci/api-contracts';

/**
 * A creation-time on-prem target. It needs nothing else: no provider account,
 * no GitHub call, and it is never forced onto a managed account. With
 * `environmentSlug` it applies to that environment only and replaces the
 * shared target for its slot there.
 */
export interface OnpremProvisioningTargetRequest {
  slot: EnvTargetSlot;
  provider: 'onprem-compose';
  ownershipMode: 'byo';
  environmentSlug?: string;
}

/** What project creation accepts: the hosted targets plus on-prem ones. */
export interface CreateDeploymentProvisioningRequest extends Omit<
  DeploymentProvisioningRequest,
  'targets'
> {
  targets: Array<
    DeploymentProvisioningTargetRequest | OnpremProvisioningTargetRequest
  >;
}

export type MvpProjectOptionKey = Exclude<ProjectOptionKey, 'e2e'>;

/*
 * The project catalog the studio offers (GET /catalog/*), from
 * @alphaci/api-contracts.
 */
export type {
  CatalogCategoriesResponse,
  CatalogTemplate,
  CatalogTemplatesResponse,
  CategorySummary,
  CentralWorkflowTagsResponse,
  NodeVersionOption,
  ProjectOptionKey,
  ProjectOptionSet,
  ProjectOptionsResponse,
  ProjectTypeOption,
  RepoShapeOption,
  WorkflowRecipeOption,
} from '@alphaci/api-contracts';

/*
 * Plan usage (GET /usage/me) and the caller's workspaces and their members
 * (GET /workspaces/me, GET /workspaces/:id/members), from
 * @alphaci/api-contracts.
 */
export type {
  UsageLimitCode,
  UsageLimitItem,
  UsageMeResponse,
  WorkspaceKind,
  WorkspaceMemberSummary,
  WorkspaceRole,
  WorkspaceSummary,
  WorkspacesMeResponse,
} from '@alphaci/api-contracts';

/** `?branch` (server default when absent), `?limit`, `?before=<next>`. */
export interface ProjectCommitsPageRequest {
  branch?: string | null;
  limit?: number;
  before?: string | null;
}

/** `?limit` (1-100, server default 50) and `?before=<next>` for GET /projects/:id/audit. */
export interface ProjectAuditPageRequest {
  limit?: number;
  before?: string | null;
}

/** POST /projects/setup, with the provisioning this app offers. */
export interface SetupProjectRequest extends Omit<
  ApiSetupProjectRequest,
  'deploymentProvisioning'
> {
  deploymentProvisioning?: DeploymentProvisioningRequest;
}

/*
 * Projects and their workflows: the project list, create and set-up results,
 * the overview, audit trail and commits, and workflow settings, from
 * @alphaci/api-contracts. A workflow file's stage includes `verify` and
 * `promote`, which a pipeline may generate.
 */
export type {
  CreateProjectResponse,
  DeploymentTargetSummary,
  DisconnectProjectResponse,
  ProjectAuditEvent,
  ProjectAuditEventsResponse,
  ProjectCommit,
  ProjectCommitsResponse,
  ProjectDashboardSnapshot,
  ProjectDashboardSnapshotFinding,
  ProjectGithubSyncStatus as ProjectAuditGithubSync,
  ProjectOverviewHealthStatus,
  ProjectOverviewResponse,
  ProjectSyncSnapshotResponse,
  ProvisionedProject,
  ProvisionedProjectsResponse,
  SetupProjectResponse,
  WorkflowFile,
  WorkflowFileMetadata,
  WorkflowHistoryEntry as WorkflowHistoryItem,
  WorkflowSettings,
  WorkflowSettingsPreviewRequest,
  WorkflowSettingsPreviewResponse,
  WorkflowSettingsResponse,
  WorkflowStage,
  WorkflowUpdatePullRequestResponse,
} from '@alphaci/api-contracts';

/*
 * On-prem: assignment ingress and bindings, the machine's tunnel and binding
 * reports, and uploaded certificates, from @alphaci/api-contracts.
 */
export type {
  BindingReport,
  OnpremAddressBinding,
  OnpremAssignmentConfig,
  OnpremAssignmentIngress,
  OnpremAssignmentRequestConfig,
  OnpremBindingStatus,
  OnpremBindingTls,
  OnpremCertificate,
  OnpremTunnelStatus,
  TunnelReport,
} from '@alphaci/api-contracts';

/** A certificate upload: an IIS .pfx export, or a PEM certificate and key. */
export type OnpremCertificateUpload =
  | { name: string; pfxBase64: string; password: string }
  | { name: string; certificatePem: string; privateKeyPem: string };
/**
 * POST /projects, with the project options and provisioning this app offers.
 */
export interface CreateProjectRequest extends Omit<
  ApiCreateProjectRequest,
  'tests' | 'deploymentProvisioning'
> {
  tests?: Partial<Record<MvpProjectOptionKey, boolean>>;
  deploymentProvisioning?: CreateDeploymentProvisioningRequest;
}

/*
 * CI runs: the project's workflow runs and the pipeline's per-stage reports
 * (GET /ci/runs), from @alphaci/api-contracts.
 */
export type {
  FriendlyMessage,
  MessageSeverity,
  ProjectCiRun,
  ProjectCiRunConclusion,
  ProjectCiRunRerunResponse,
  ProjectCiRunStage,
  ProjectCiRunStatus,
  ProjectCiRunsResponse,
  RunGroup,
  RunOverallStatus,
  RunsResponse,
  SonarIssue,
  StageCheck,
  StageId,
  StageReport,
  StageResults,
  StageStatus,
  TestCase,
  TestCaseNote,
  TestCaseStatus,
  TestCaseStep,
} from '@alphaci/api-contracts';

/*
 * Deployment history, previews and drift: defined once in
 * @alphaci/api-contracts, which the API uses for these responses too. The
 * aliases keep the names this app already uses.
 */
export type {
  DeploymentHistoryItem as ProjectDeploymentHistoryItem,
  DeploymentHistoryResponse as ProjectDeploymentsResponse,
  DeploymentHistoryStatus,
  ProjectBranchPreview,
  ProjectBranchPreviewStatus,
  PreviewSurface as ProjectBranchPreviewSurface,
  ProjectPreviewDeploy,
  ProjectPreviewsResponse,
  DeploymentDriftFinding as ProjectDriftFinding,
  DeploymentDriftResponse as ProjectDriftResponse,
  DeploymentDriftSeverity as ProjectDriftSeverity,
  DeploymentDriftStatus as ProjectDriftStatus,
  ProjectDriftRepairAction,
  ProjectDriftRepairResponse,
} from '@alphaci/api-contracts';

/*
 * Groups (Teams), their members and delivery projects (Projects): the
 * responses of /groups and /delivery-projects, from @alphaci/api-contracts.
 * features/groups/data/hierarchy-contracts.ts names them for the hierarchy.
 */
export type {
  DeliveryProject as HierarchyDeliveryProject,
  Group as HierarchyGroup,
  GroupMember as HierarchyGroupMember,
} from '@alphaci/api-contracts';

/*
 * QA release-tracker responses (team to-dos, QA history, semantic coverage,
 * import previews, special access), from @alphaci/api-contracts. The feature
 * repositories read them; their normalizers build the view types.
 */
export type {
  ImportSheet,
  ProjectSemanticCoverage,
  ProjectTodo,
  ProjectTodoList,
  QaHistoryEvent,
  QaHistoryPage,
  QaImportPreviewResponse,
  SpecialAccessResponse,
} from '@alphaci/api-contracts';

/*
 * Environment variables and custom domains, also from @alphaci/api-contracts.
 * `provider` on these is the open DeploymentProvider, not CreatableEnvProvider.
 */
export type {
  AddCustomDomainRequest,
  CustomDomain,
  DeleteEnvVarMetadataResponse,
  DeploymentProvider,
  DomainVerificationChallenge,
  EnvLane,
  EnvVarMetadata,
  EnvVarScope,
  ProvisionEnvVarsRequest,
  ProvisionEnvVarsResponse,
  RemoveCustomDomainResponse,
  ValidateEnvVarsRequest,
  ValidateEnvVarsResponse,
} from '@alphaci/api-contracts';

/*
 * The caller's GitHub repositories and onboarding an existing one, from
 * @alphaci/api-contracts. Discovery always lists its warnings.
 */
export type {
  ExistingRepoDiscoveryResponse as DiscoverExistingRepoResponse,
  ExistingRepoSetupPullRequestResponse as SetupExistingRepoPrResponse,
  ExistingRepoWarning,
  ExistingRepoWarningCode,
  GitHubRepo,
  GitHubReposResponse,
} from '@alphaci/api-contracts';

/**
 * UI state type for the result of POST /api/v1/projects (unified endpoint).
 * Derived from CreateProjectResponse plus helpers computed on the client side.
 */
export interface CreateProjectResult {
  hostAssignments?: CreateProjectResponse['hostAssignments'];
  hostAssignmentError?: string;
  /** Database ID of the provisioned project record. */
  id: string;
  repoFullName: string;
  repoUrl: string;
  status: 'provisioned';
  /** Full path of the committed workflow file, e.g. `.github/workflows/ci.yml`. */
  workflowPath: string;
  workflowFiles?: WorkflowFileMetadata[];
  /** Basename of the workflow file, derived from workflowPath. */
  outputFileName: string;
  githubCommitSha: string;
  githubCommitUrl: string | null;
  projectTypeId: string;
  workflowRecipeId: string;
  /** Branch names always created by the unified endpoint: main, uat, develop. */
  branchesCreated: string[];
  /** Additional workflow file paths committed for microservices shapes. */
  additionalWorkflowPaths?: string[];
  secondaryRepoFullName?: string;
  secondaryRepoUrl?: string;
  secondaryProjectId?: string;
  secondaryRepoError?: string;
  deploymentProvisioning?: DeploymentProvisioningResult;
}
