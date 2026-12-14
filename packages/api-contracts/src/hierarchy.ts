import type { DeploymentProvisioningResult } from './deployment-provisioning.js';
import type { Group, LifecycleStatus } from './groups.js';

export type HierarchyRepositoryStatus = 'pending' | 'active' | 'archived';

export type AssignmentDesiredState = 'assigned' | 'unassigned';

export type AssignmentEffectiveState =
  'unknown' | 'pending' | 'active' | 'revoking' | 'revoked' | 'failed';

export type AssignmentStatus = 'pending' | 'active' | 'revoked' | 'failed';

export type GithubAccessSyncState =
  'pending' | 'syncing' | 'verified' | 'failed' | 'drift_detected';

export type ConfigurationEnvironmentScope = 'non_production' | 'production';

export type DeliveryProjectMemberKind = 'developer' | 'qa';

export type DeliveryProjectMemberStatus = 'active' | 'removed';

export type HierarchyGithubSyncMode = 'live' | 'stub';

export interface DirectoryEntry {
  id: string | null;
  login: string;
  name: string | null;
  email: string | null;
  avatarUrl: string | null;
  hasAccount: boolean;
}

export interface GroupDeleteResponse {
  id: string;
  deleted: true;
}

export interface MyGroupsResponse {
  items: Group[];
}

export interface HierarchySystem {
  id: string;
  groupId: string;
  name: string;
  description: string | null;
  ownerId: string | null;
  status: LifecycleStatus;
  archivedAt: string | null;
  createdAt: string;
  updatedAt: string;
  deliveryProjectCount: number;
}

export interface HierarchyRepository {
  id: string;
  deliveryProjectId: string;
  groupId: string;
  name: string;
  repoFullName: string | null;
  githubRepoId: string | null;
  visibility: 'private';
  createdBy: string | null;
  status: HierarchyRepositoryStatus;
  archivedAt: string | null;
  provisionedProjectId: string | null;
  createdAt: string;
  updatedAt: string;
  assignmentCount: number;
  htmlUrl: string | null;
}

export interface RepositoryHostingFailure {
  slot: string;
  provider: string;
  reason: string;
}

export interface RepositoryHostingSummary {
  outcome: 'provisioned' | 'partial' | 'failed' | 'skipped';
  failures: RepositoryHostingFailure[];
}

export interface CreatedRepositoryResponse extends HierarchyRepository {
  provisioning: {
    projectId: string;
    repoFullName: string;
    repoUrl: string;
    workflowPath: string;
    branchesCreated: string[];
    hosting: RepositoryHostingSummary;
    deploymentProvisioning: DeploymentProvisioningResult;
  };
}

export interface RepositoryAssignment {
  id: string;
  repositoryId: string;
  userId: string;
  accessLevel: 'write';
  desiredState: AssignmentDesiredState;
  effectiveState: AssignmentEffectiveState;
  status: AssignmentStatus;
  assignedBy: string;
  createdAt: string;
  updatedAt: string;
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
  syncState: GithubAccessSyncState;
  githubTeamSlug: string | null;
  lastError: string | null;
  retryCount: number;
  lastSyncedAt: string | null;
  isHighPriorityFailure: boolean;
}

export interface RepositoryAccessStatusResponse {
  items: RepositoryAccessStatus[];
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

export interface ConfigurationItemMetadata {
  name: string;
  environmentScope: ConfigurationEnvironmentScope;
  updatedAt: string;
}

export interface RepositoryConfigurationResponse {
  variables: ConfigurationItemMetadata[];
  secrets: ConfigurationItemMetadata[];
}

export interface ConfigurationWriteResponse {
  written: true;
}

export interface ConfigurationDeleteResponse {
  deleted: true;
}

export interface DeliveryProjectMember {
  id: string;
  deliveryProjectId: string;
  userId: string;
  memberKind: DeliveryProjectMemberKind;
  status: DeliveryProjectMemberStatus;
  addedBy: string | null;
  createdAt: string;
  updatedAt: string;
  login: string | null;
  name: string | null;
  avatarUrl: string | null;
}

export interface ProjectMemberGithubAccess {
  syncMode: HierarchyGithubSyncMode;
  repositoriesQueued: number;
}

export interface ProjectMembersResponse {
  items: DeliveryProjectMember[];
}

export interface ProjectMemberChangeResponse {
  member: DeliveryProjectMember;
  githubAccess: ProjectMemberGithubAccess;
}

export interface ProjectMembersSyncResponse
  extends ProjectMembersResponse, ProjectMemberGithubAccess {}

export type GroupActivityTargetType =
  | 'group'
  | 'system'
  | 'delivery_project'
  | 'repository'
  | 'assignment'
  | 'configuration';

export type GroupActivityGithubLinkType =
  'commit' | 'pull_request' | 'workflow_run' | 'deployment';

export interface GroupActivityGithubLink {
  type: GroupActivityGithubLinkType;
  url: string;
}

export interface GroupActivityItem {
  id: string;
  eventCode: string;
  message: string;
  actorUserId: string | null;
  actorLabel: string | null;
  targetType: GroupActivityTargetType;
  targetId: string | null;
  metadata: Record<string, unknown>;
  createdAt: string;
  githubLink?: GroupActivityGithubLink;
}

export interface GroupActivityResponse {
  items: GroupActivityItem[];
  nextCursor: string | null;
}
