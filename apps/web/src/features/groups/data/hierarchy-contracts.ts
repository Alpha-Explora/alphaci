import type {
  AppRole,
  ConfigurationEnvironmentScope,
  DeploymentProvisioningRequest,
  GithubAccessSyncState,
  HierarchyDeliveryProject,
  HierarchyGroup,
  HierarchyGroupMember,
  HierarchyRepositoryStatus,
  LifecycleStatus,
  MemberStatus,
  WorkspaceRole,
} from '@/shared/api/contracts';

export type {
  AssignmentDesiredState,
  AssignmentEffectiveState,
  AssignmentStatus,
  ConfigurationDeleteResponse,
  ConfigurationEnvironmentScope,
  ConfigurationItemMetadata,
  ConfigurationWriteResponse,
  CreatedRepositoryResponse,
  DeliveryProjectMember,
  DeliveryProjectMemberKind,
  GroupActivityGithubLink,
  GroupActivityGithubLinkType,
  GroupActivityItem,
  GroupActivityResponse,
  GroupActivityTargetType,
  GroupDeleteResponse,
  HierarchyRepository,
  HierarchySystem,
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
  RepositoryHostingFailure,
  DirectoryEntry as InternalUserDirectoryEntry,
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

export type GroupStatus = LifecycleStatus;
export type GroupMemberStatus = MemberStatus;

export type SystemStatus = LifecycleStatus;
export type DeliveryProjectStatus = LifecycleStatus;
export type RepositoryStatus = HierarchyRepositoryStatus;

export type ConfigurationType = 'variable' | 'secret';
export type GithubSyncState = GithubAccessSyncState;

export type GroupActivityType =
  'assignment' | 'configuration' | 'membership' | 'github';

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

export interface UpdateRepositoryRequest {
  name?: string;
}

export interface CreateAssignmentRequest {
  userId: string;
  accessLevel?: 'write';
}

export interface PutConfigurationValueRequest {
  value: string;
  environmentScope: ConfigurationEnvironmentScope;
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
