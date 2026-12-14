import type {
  AppRole,
  DeploymentProvisioningRequest,
  DeploymentProvisioningResult,
  HierarchyDeliveryProject,
  HierarchyGroup,
  HierarchyGroupMember,
  WorkspaceRole,
} from '@/shared/api/contracts';

export function isGlobalCreatorRole(
  appRole: AppRole | null | undefined,
): boolean {
  return appRole === 'admin' || appRole === 'lead';
}

export type GroupRole = WorkspaceRole;

export type GrantableRole = Exclude<GroupRole, 'admin'>;

export const GROUP_ROLE_LABELS: Record<GroupRole, string> = {
  admin: 'Lead',
  delegated_lead: 'Delegated lead',
  member: 'Member',
  viewer: 'Viewer',
};

export function memberRoleLabel(member: {
  role: GroupRole;
  appRole?: AppRole | null;
}): string {
  switch (member.appRole) {
    case 'admin':
      return 'Admin';
    case 'lead':
      return 'Product owner';
    case 'qa':
      return 'QA Team';
    case 'member':
      return 'Developer';
    default:
      return GROUP_ROLE_LABELS[member.role];
  }
}

export const GROUP_ROLE_RANK: Record<GroupRole, number> = {
  admin: 4,
  delegated_lead: 3,
  member: 2,
  viewer: 1,
};

export function isGroupManagerRole(
  role: GroupRole | null | undefined,
): boolean {
  return role === 'admin' || role === 'delegated_lead';
}

export type GroupStatus = 'active' | 'archived';
export type GroupMemberStatus = 'invited' | 'active' | 'removed';

export type SystemStatus = 'active' | 'archived';
export type DeliveryProjectStatus = 'active' | 'archived';
export type RepositoryStatus = 'pending' | 'active' | 'archived';

export type AssignmentDesiredState = 'assigned' | 'unassigned';
export type AssignmentEffectiveState =
  'unknown' | 'pending' | 'active' | 'revoking' | 'revoked' | 'failed';
export type AssignmentStatus = 'pending' | 'active' | 'revoked' | 'failed';

export type GithubSyncState =
  'pending' | 'syncing' | 'verified' | 'failed' | 'drift_detected';

export type ConfigurationEnvironmentScope = 'non_production' | 'production';
export type ConfigurationType = 'variable' | 'secret';
export type ConfigurationAction = 'create' | 'update' | 'delete';
export type ConfigurationApprovalState =
  'not_required' | 'pending' | 'approved' | 'rejected';
export type ConfigurationGithubSyncState = 'pending' | 'synced' | 'failed';

export type GroupActivityTargetType =
  | 'group'
  | 'system'
  | 'delivery_project'
  | 'repository'
  | 'assignment'
  | 'configuration';
export type GroupActivityType =
  'assignment' | 'configuration' | 'membership' | 'github';
export type GroupActivityGithubLinkType =
  'commit' | 'pull_request' | 'workflow_run' | 'deployment';

export type GroupSummary = HierarchyGroup;

export interface CreateGroupRequest {
  name: string;
  description?: string;
  businessUnit?: string;
}

export interface UpdateGroupRequest {
  name?: string;
  description?: string;
  businessUnit?: string;
}

export interface TransferGroupRequest {
  newManagerUserId: string;
}

export interface InternalUserDirectoryEntry {
  id: string | null;
  login: string;
  name: string | null;
  email: string | null;
  avatarUrl: string | null;
  hasAccount: boolean;
}

export type GroupMember = HierarchyGroupMember;

export interface AddGroupMemberRequest {
  userId: string;
  role?: GrantableRole;
  deliveryProjectIds?: string[];
}

export interface TeamProjectChoice {
  deliveryProjectId: string;
  name: string;
}

export interface HierarchySystem {
  id: string;
  groupId: string;
  name: string;
  description: string | null;
  status: SystemStatus;
  deliveryProjectCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface CreateSystemRequest {
  name: string;
  description?: string;
}

export interface UpdateSystemRequest {
  name?: string;
  description?: string;
}

export type DeliveryProject = HierarchyDeliveryProject;

export interface CreateDeliveryProjectRequest {
  name: string;
  description?: string;
}

export interface UpdateDeliveryProjectRequest {
  name?: string;
  description?: string;
}

export interface HierarchyRepository {
  id: string;
  deliveryProjectId: string;
  name: string;
  status: RepositoryStatus;
  visibility: 'private';
  provisionedProjectId: string | null;
  repoFullName: string | null;
  htmlUrl: string | null;
  assignmentCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface CreateRepositoryRequest {
  name: string;
  projectTypeId: string;
  visibility?: 'private' | 'public';
  workflowRecipeId?: string;
  serviceName?: string;
  repoShape?: 'standalone' | 'mono' | 'monorepo';
  servicePath?: string;
  nodeVersion?: string;
  coverageThreshold?: number;
  tests?: Partial<Record<string, boolean>>;
  outputFileName?: string;
  deploymentProvisioning?: DeploymentProvisioningRequest;
}

export type RepositoryHostingOutcome =
  'provisioned' | 'partial' | 'failed' | 'skipped';

export interface RepositoryHostingFailure {
  slot: string;
  provider: string;
  reason: string;
}

export interface CreatedRepositoryResponse extends HierarchyRepository {
  provisioning: {
    projectId: string;
    repoFullName: string;
    repoUrl: string;
    workflowPath: string;
    branchesCreated: string[];
    hosting: {
      outcome: RepositoryHostingOutcome;
      failures: RepositoryHostingFailure[];
    };
    deploymentProvisioning?: DeploymentProvisioningResult;
  };
}

export type DeliveryProjectMemberKind = 'developer' | 'qa';

export interface DeliveryProjectMember {
  id: string;
  deliveryProjectId: string;
  userId: string;
  memberKind: DeliveryProjectMemberKind;
  status: 'active' | 'removed';
  addedBy: string | null;
  createdAt: string;
  updatedAt: string;
  login: string | null;
  name: string | null;
  avatarUrl: string | null;
}

export interface ProjectMemberGithubAccess {
  syncMode: 'live' | 'stub';
  repositoriesQueued: number;
}

export interface ProjectMembersResponse {
  items: DeliveryProjectMember[];
}

export interface ProjectMemberChangeResponse {
  member: DeliveryProjectMember;
  githubAccess: ProjectMemberGithubAccess;
}

export interface ProjectMembersSyncResponse {
  items: DeliveryProjectMember[];
  syncMode: 'live';
  repositoriesQueued: number;
}

export interface UpdateRepositoryRequest {
  name?: string;
}

export interface RepositoryAssignment {
  id: string;
  repositoryId: string;
  userId: string;
  login: string | null;
  name: string | null;
  avatarUrl: string | null;
  desiredState: AssignmentDesiredState;
  effectiveState: AssignmentEffectiveState;
  status: AssignmentStatus;
  accessLevel: 'write';
  assignedBy: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface CreateAssignmentRequest {
  userId: string;
  accessLevel?: 'write';
}

export interface RepositoryAccessStatus {
  assignmentId: string;
  repositoryId: string;
  userId: string;
  login: string | null;
  name: string | null;
  desiredState: AssignmentDesiredState;
  effectiveState: AssignmentEffectiveState;
  status: AssignmentStatus;
  syncState: GithubSyncState;
  githubTeamSlug: string | null;
  lastError: string | null;
  retryCount: number;
  lastSyncedAt: string | null;
  isHighPriorityFailure: boolean;
}

export interface RepositoryAccessStatusResponse {
  items: RepositoryAccessStatus[];
}

export interface ConfigurationItemMetadata {
  name: string;
  environmentScope: ConfigurationEnvironmentScope;
  updatedAt: string;
}

export interface RepositoryConfigurationResponse {
  variables: ConfigurationItemMetadata[];
  secrets: ConfigurationItemMetadata[];
}

export interface PutConfigurationValueRequest {
  value: string;
  environmentScope: ConfigurationEnvironmentScope;
}

export interface ConfigurationWriteResponse {
  name: string;
  configurationType: ConfigurationType;
  environmentScope: ConfigurationEnvironmentScope;
  action: ConfigurationAction;
  githubSyncState: ConfigurationGithubSyncState;
  updatedAt: string;
}

export interface MyAssignedRepository {
  assignmentId: string;
  repositoryId: string;
  repositoryName: string;
  repoFullName: string | null;
  htmlUrl: string | null;
  deliveryProjectId: string | null;
  deliveryProjectName: string | null;
  systemId: string | null;
  systemName: string | null;
  groupId: string | null;
  groupName: string | null;
  status: AssignmentStatus;
  effectiveState: AssignmentEffectiveState;
  accessLevel: 'write';
  updatedAt: string;
}

export interface MyAssignedRepositoriesResponse {
  items: MyAssignedRepository[];
}

export interface MyGroupsResponse {
  items: GroupSummary[];
}

export interface GroupActivityGithubLink {
  type: GroupActivityGithubLinkType;
  url: string;
}

export interface GroupActivityItem {
  id: string;
  eventCode: string;
  message: string;
  actorUserId: string | null;
  actorLabel: string;
  targetType: GroupActivityTargetType;
  targetId: string | null;
  metadata: Record<string, unknown>;
  createdAt: string;
  githubLink?: GroupActivityGithubLink;
}

export interface GroupActivityQuery {
  memberId?: string;
  systemId?: string;
  deliveryProjectId?: string;
  repositoryId?: string;
  activityType?: GroupActivityType;
  status?: string;
  dateFrom?: string;
  dateTo?: string;
  cursor?: string;
  limit?: number;
}

export interface GroupActivityResponse {
  items: GroupActivityItem[];
  nextCursor: string | null;
}

export type HierarchyGithubSyncMode = 'stub' | 'live';

export interface HierarchyCapability {
  enabled: boolean;
  githubSyncMode: HierarchyGithubSyncMode;
}
