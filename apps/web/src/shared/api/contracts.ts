import type {
  ProjectAuditCategory,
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

export type {
  AppRole,
  AppRoleSource,
  AuthMeResponse,
  PlatformRole,
  SessionUser,
  PersonNameEntry,
  UpdateProfileResponse,
  SubscriptionInfo,
  SubscriptionPlan,
  SubscriptionProvider,
  SubscriptionResponse,
  SubscriptionStatus,
} from '@alphaci/api-contracts';

export type { LegacyOnpremHost } from '@alphaci/api-contracts';

export type CreatableEnvProvider = 'render' | 'vercel';
export type DeploymentTargetProvider = CreatableEnvProvider | 'onprem-compose';
export type EnvEnvironment = RenderEnvironmentName;
export type EnvOwnershipMode = DeploymentOwnershipMode;
export type EnvTargetSlot = DeploymentSlot;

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

export const APP_ROLE_BADGE_LABELS: Record<AppRole, string> = {
  admin: 'Admin',
  lead: 'Product owner',
  qa: 'QA Team',
  member: 'Developer',
};

export type ClientCompositionInfo = ApiClientCompositionInfo<
  CapabilityKey,
  CapabilityEdition
>;
export type CapabilitiesResponse = ApiCapabilitiesResponse<
  CapabilityKey,
  CapabilityEdition
>;

export type {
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

export interface CreateProviderConnectionRequest extends Omit<
  ApiCreateProviderConnectionRequest,
  'provider'
> {
  provider: CreatableEnvProvider;
}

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

export type {
  DeploymentLogLine,
  DeploymentLogsResponse,
  DeploymentLogsSource,
  DeploymentLogStreamEvent,
  DeploymentLogsWindow,
  LogDirection,
  LogFilterKey,
  LogLevel,
  LogLineType,
} from '@alphaci/api-contracts';

export type {
  DeploymentProviderAvailability,
  DeploymentProviderSummary,
  DeploymentProvidersResponse,
} from '@alphaci/api-contracts';

export interface CreateDeploymentTargetRequest extends Omit<
  ApiCreateDeploymentTargetRequest,
  'provider'
> {
  provider: DeploymentTargetProvider;
}

export type {
  AddProjectEnvironmentRequest,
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

export interface OnpremProvisioningTargetRequest {
  slot: EnvTargetSlot;
  provider: 'onprem-compose';
  ownershipMode: 'byo';
  environmentSlug?: string;
}

export interface CreateDeploymentProvisioningRequest extends Omit<
  DeploymentProvisioningRequest,
  'targets'
> {
  targets: Array<
    DeploymentProvisioningTargetRequest | OnpremProvisioningTargetRequest
  >;
}

export type MvpProjectOptionKey = Exclude<ProjectOptionKey, 'e2e'>;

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

export type {
  UsageLimitCode,
  UsageLimitItem,
  UsageMeResponse,
  WorkspaceKind,
  WorkspaceRole,
  WorkspaceSummary,
  WorkspacesMeResponse,
} from '@alphaci/api-contracts';

export interface ProjectCommitsPageRequest {
  branch?: string | null;
  limit?: number;
  before?: string | null;
}

export interface ProjectAuditPageRequest {
  limit?: number;
  before?: string | null;
  category?: ProjectAuditCategory;
  actorId?: string;
  repositoryId?: string;
  since?: string;
  search?: string;
}

export interface SetupProjectRequest extends Omit<
  ApiSetupProjectRequest,
  'deploymentProvisioning'
> {
  deploymentProvisioning?: DeploymentProvisioningRequest;
}

export type {
  CreateProjectResponse,
  DeploymentTargetSummary,
  DisconnectProjectResponse,
  ProjectAuditCategory,
  ProjectAuditEvent,
  ProjectAuditEventsResponse,
  ProjectAuditPerson,
  ProjectAuditRepository,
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

export type OnpremCertificateUpload =
  | { name: string; pfxBase64: string; password: string }
  | { name: string; certificatePem: string; privateKeyPem: string };
export interface CreateProjectRequest extends Omit<
  ApiCreateProjectRequest,
  'tests' | 'deploymentProvisioning'
> {
  tests?: Partial<Record<MvpProjectOptionKey, boolean>>;
  deploymentProvisioning?: CreateDeploymentProvisioningRequest;
}

export type {
  FriendlyMessage,
  MessageSeverity,
  ProjectCiRun,
  ProjectCiRunConclusion,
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

export type {
  DeploymentHistoryItem as ProjectDeploymentHistoryItem,
  DeploymentHistoryResponse as ProjectDeploymentsResponse,
  DeploymentHistoryStatus,
  ProjectBranchPreview,
  ProjectBranchPreviewStatus,
  PreviewSurface as ProjectBranchPreviewSurface,
  ProjectPreviewDeploy,
  ProjectPreviewsResponse,
  MobileApp,
  MobileBuild,
  MobileBuildBranch,
  MobileBuildDownloadResponse,
  GithubOrganization,
  GithubOrganizationAccess,
  GithubOrganizationsResponse,
  PlatformAdminRecord,
  Instance,
  InstanceOutage,
  InstancesResponse,
  InstanceState,
  SaveInstanceRequest,
  MobileBuildRun,
  MobileBuildsResponse,
  MobileFramework,
  QaMobileApp,
  QaMobileAppsResponse,
  SetupMobileBuildsResponse,
  DeploymentDriftFinding as ProjectDriftFinding,
  DeploymentDriftResponse as ProjectDriftResponse,
  DeploymentDriftSeverity as ProjectDriftSeverity,
  DeploymentDriftStatus as ProjectDriftStatus,
  ProjectDriftRepairAction,
  ProjectDriftRepairResponse,
} from '@alphaci/api-contracts';

export type {
  AssignmentDesiredState,
  AssignmentEffectiveState,
  AssignmentStatus,
  ConfigurationDeleteResponse,
  ConfigurationEnvironmentScope,
  ConfigurationItemMetadata,
  ConfigurationWriteResponse,
  DeliveryProject as HierarchyDeliveryProject,
  DeliveryProjectMember,
  DeliveryProjectMemberKind,
  DirectoryEntry,
  GithubAccessSyncState,
  Group as HierarchyGroup,
  GroupActivityGithubLink,
  GroupActivityGithubLinkType,
  GroupActivityItem,
  GroupActivityResponse,
  GroupActivityTargetType,
  GroupDeleteResponse,
  GroupMember as HierarchyGroupMember,
  HierarchyRepository,
  HierarchyRepositoryStatus,
  HierarchySystem,
  LifecycleStatus,
  MemberStatus,
  MyAssignedRepositoriesResponse,
  MyAssignedRepository,
  MyGroupsResponse,
  ProjectMemberChangeResponse,
  ProjectMemberGithubAccess,
  ProjectMembersResponse,
  ProjectMembersSyncResponse,
  RepositoryAccessStatus,
  RepositoryAccessStatusResponse,
  RepositoryAssignment,
  RepositoryConfigurationResponse,
} from '@alphaci/api-contracts';

export type {
  BrowserTestsAddResponse,
  BrowserTestsOwnTests,
  BrowserTestsStatusResponse,
  BrowserTestsVisual,
  AdminUserActivity,
  AdminUserDetail,
  AdminUserError,
  AdminUserListItem,
  AdminUserProject,
  AdminUsersPage,
  AdminUserWorkflow,
  FeedbackCategory,
  FeedbackRecord,
  FeedbackStatus,
  ImportSheet,
  ProjectSemanticCoverage,
  NotificationItem,
  NotificationPreferences,
  NotificationsListResponse,
  NotificationsResponse,
  NotificationStreamSnapshot,
  NotificationSwitch,
  BoardCard,
  BoardColor,
  BoardColumn,
  BoardStage,
  ProjectBoard,
  SaveBoardColumnsRequest,
  ProjectTodo,
  ProjectTodoList,
  ProjectTodoStatus,
  TodoPerson,
  QaHistoryEvent,
  QaHistoryPage,
  QaImportPreviewResponse,
  ImportStoryRow,
  StoryComment as StoryCommentWire,
  StoryCommentList as StoryCommentListWire,
  StoryImage as StoryImageWire,
  StoryImageList as StoryImageListWire,
  StoryImportResult,
  SpecialAccessResponse,
} from '@alphaci/api-contracts';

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

export type {
  ExistingRepoDiscoveryResponse as DiscoverExistingRepoResponse,
  ExistingRepoSetupPullRequestResponse as SetupExistingRepoPrResponse,
  ExistingRepoWarning,
  ExistingRepoWarningCode,
  GitHubRepo,
  ImportableRepositoriesResponse,
  ImportableRepository,
  ImportedRepository,
  ImportRepositoriesRequest,
  ImportRepositoriesResponse,
} from '@alphaci/api-contracts';

export interface CreateProjectResult {
  hostAssignments?: CreateProjectResponse['hostAssignments'];
  hostAssignmentError?: string;
  id: string;
  repoFullName: string;
  repoUrl: string;
  status: 'provisioned';
  workflowPath: string;
  workflowFiles?: WorkflowFileMetadata[];
  outputFileName: string;
  githubCommitSha: string;
  githubCommitUrl: string | null;
  projectTypeId: string;
  workflowRecipeId: string;
  branchesCreated: string[];
  additionalWorkflowPaths?: string[];
  secondaryRepoFullName?: string;
  secondaryRepoUrl?: string;
  secondaryProjectId?: string;
  secondaryRepoError?: string;
  deploymentProvisioning?: DeploymentProvisioningResult;
}

export type {
  IterationRevisionType,
  IterationVersion,
  ProjectIteration as ProjectIterationWire,
  ProjectIterationCurrent as ProjectIterationCurrentWire,
  ProjectIterationList as ProjectIterationListWire,
  QaPromotionMergeAllResult as MergeAllResultWire,
  QaPromotionMergeResult as QaPromotionMergeWire,
  QaPromotionStatus as QaPromotionStatusWire,
  StartedIteration as StartedIterationWire,
} from '@alphaci/api-contracts';

export type {
  BacklogPriority,
  QaChecklistTargetPersona as ChecklistTargetPersona,
  QaChecklistVerificationType as ChecklistVerificationType,
  QaOverviewDefectCounts as TeamQaDefectCounts,
  QaOverviewIteration as TeamQaIteration,
  QaOverviewLatestRun as TeamQaLatestRun,
  QaOverviewMembership as TeamQaMembership,
  QaOverviewProjectCounts as TeamQaProjectCounts,
  QaOverviewPromotion as TeamQaPromotion,
  QaProgressCounts as ProgressCounts,
  QaRequirement as RequirementWire,
  QaRequirementBatch as RequirementBatchWire,
  QaRequirementItem as RequirementItemWire,
  QaRequirementKind as RequirementKind,
  QaRequirementList as ProjectRequirementsResponseWire,
  QaRequirementsOverview as RequirementsOverviewWire,
  QaRequirementSummary as TeamQaRequirementSummary,
  QaRequirementTestCategory as TestCategoryWire,
  QaStoryTestCases as StoryTestCasesWire,
  UpdateStoryRequest,
  ProjectMyQaItems as ProjectMyQaItemsWire,
  QaMyItemsFeedItem as MyQaItemsFeedItemWire,
  ProjectQaCurrentRun as ProjectQaCurrentRunWire,
  ProjectQaRun as ProjectQaRunWire,
  ProjectQaRunItem as ProjectQaRunItemWire,
  ProjectQaRunTestCase as RunTestCaseWire,
  ProjectQaRunTestCategory as RunTestCategoryWire,
  PlaywrightLiveFinishedTest as PlaywrightLiveTestWire,
  ProjectFolderRepositoryRole as FolderRepoRole,
  ProjectFolderRepositoryView as ProjectFolderRepository,
  ProjectFolderView as ProjectFolderWire,
  DeletedProjectRepository,
  DeliveryProjectDeleteResponse,
  RepositoryMoveOutcome,
  TeamArchivedProject,
  TeamFolderProject,
  TeamFolderRepository,
  TeamProjectFolder,
  TeamProjectFoldersResponse,
  TeamUnfiledProject,
  PlaywrightLiveResponse as PlaywrightLiveResponseWire,
  PlaywrightLiveRun as PlaywrightLiveRunWire,
  PlaywrightLiveRunningTest,
  PlaywrightLiveStatus,
  QaAttachment as QaAttachmentWire,
  QaAttachmentContentTypeName,
  QaAttachmentKind,
  QaAttachmentList as QaAttachmentListWire,
  QaAttachmentSource,
  QaAutomatedResult as QaAutomatedResultWire,
  QaAutomationDispatchFailure as ProjectDispatchFailure,
  QaAutomationDispatchResult as ProjectDispatched,
  QaProjectDispatchResult as ProjectDispatchResult,
  QaRunAttachmentsState,
  QaRunItemAttachmentRef,
  QaProjectReport as QaProjectReportWire,
  QaProjectReportDefect,
  QaProjectReportRepository,
  QaReportDefect,
  QaReportDefectStatus,
  QaReportSignoffHistoryEntry as QaReportSignoffEntry,
  QaReportSummary,
  QaHeadStatus as HeadStatusWire,
  QaAutomationFailure as QaTestFailureWire,
  QaAutomationTestResults as QaStageTestsWire,
  QaProgress as RequirementProgress,
  QaRunAutomation as QaRunAutomationWire,
  QaStageAutomation as QaStageAutomationWire,
  QaVerificationStatusCounts as TeamQaVerificationCounts,
} from '@alphaci/api-contracts';

export type {
  GitHubBranchSummary as RepoBranch,
  ProjectBranchesResponse,
  GitHubContentEntryType as RepoEntryType,
  GitHubContentEntry as RepoContentEntry,
  GitHubFileContent as RepoFileContent,
  GitHubContentListing as RepoContentListing,
  GitHubWorkflowRunSummary as WorkflowRunSummary,
  ProjectWorkflowRunsResponse,
  GitHubRunStep as RunStep,
  GitHubRunJob as RunJob,
  ProjectLogUnavailableReason,
  ProjectJobLogResponse as JobLogResponse,
  GitHubPullRequestSummary as PullRequestSummary,
  ProjectPullRequestsResponse,
  GitHubPullRequestFile as PullRequestFile,
  GitHubPathCommit as RepoPathCommit,
  ProjectFileCommitsResponse as RepoFileCommits,
  ProjectRunFailureEntry,
  ProjectRunFailureLogResponse as RunFailureLogResponse,
  GitHubCheckAnnotation as CheckAnnotation,
  GitHubPullRequestCheck as PullRequestCheck,
  GitHubPullRequestDetail as PullRequestDetail,
  ProjectPullRequestDetailResponse as PullRequestDetailResponse,
  ProjectPullRequestConflicts as PullRequestConflicts,
  ProjectPullRequestMergeResponse as PullRequestMergeResponse,
  ProjectPullRequestReview as PullRequestReview,
  ProjectPullRequestReviewInput as PullRequestReviewInput,
  WaitingPullRequest,
  WaitingPullRequestsResponse,
  GitHubComparisonCommit as ComparisonCommit,
  GitHubBranchComparison as BranchComparison,
  ProjectBranchComparisonResponse as BranchComparisonResponse,
  ProjectPullRequestCreateInput as CreatePullRequestInput,
  ProjectPullRequestCreateResponse as CreatePullRequestResponse,
} from '@alphaci/api-contracts';
