import type {
  AssignmentDesiredState,
  AssignmentEffectiveState,
  AssignmentStatus,
  ConfigurationEnvironmentScope,
  DeliveryProjectMemberKind,
  DeliveryProjectMemberStatus,
  GithubAccessSyncState,
  HierarchyRepositoryStatus,
} from '@alphaci/api-contracts';
import type { WorkspaceRole } from '#modules/identity-access/workspaces/index.js';
import { OUTBOX_TOPICS } from '#kernel/events/outbox-topics';

export type GroupRole = WorkspaceRole;

export const GROUP_ROLE_LABELS: Record<GroupRole, string> = {
  admin: 'Lead',
  delegated_lead: 'Delegated lead',
  member: 'Member',
  viewer: 'Viewer',
};

export const GROUP_MANAGER_ROLES: GroupRole[] = ['admin', 'delegated_lead'];

export type LifecycleStatus = 'active' | 'archived';

export type MemberStatus = 'invited' | 'active' | 'removed';

export type RepositoryStatus = HierarchyRepositoryStatus;

export type { DeliveryProjectMemberKind, DeliveryProjectMemberStatus };

export type DesiredState = AssignmentDesiredState;

export type EffectiveState = AssignmentEffectiveState;

export type { AssignmentStatus };

export type SyncState = GithubAccessSyncState;

export type EnvironmentScope = ConfigurationEnvironmentScope;

export type ConfigurationType = 'variable' | 'secret';

export type ConfigurationAction = 'create' | 'update' | 'delete';

export type ApprovalState =
  'not_required' | 'pending' | 'approved' | 'rejected';

export type ConfigurationSyncState = 'pending' | 'synced' | 'failed';

export const HIERARCHY_OUTBOX_TOPICS = {
  grant: OUTBOX_TOPICS.hierarchyAssignmentGrant,
  revoke: OUTBOX_TOPICS.hierarchyAssignmentRevoke,
} as const;

export type HierarchyOutboxTopic =
  (typeof HIERARCHY_OUTBOX_TOPICS)[keyof typeof HIERARCHY_OUTBOX_TOPICS];

export const HIERARCHY_EVENT_CODES = {
  groupCreated: 'hierarchy.group.created',
  groupUpdated: 'hierarchy.group.updated',
  groupArchived: 'hierarchy.group.archived',
  groupReopened: 'hierarchy.group.reopened',
  groupDeleted: 'hierarchy.group.deleted',
  groupManagerTransferred: 'hierarchy.group.manager_transferred',
  memberAdded: 'hierarchy.group.member_added',
  memberRoleChanged: 'hierarchy.group.member_role_changed',
  memberRemoved: 'hierarchy.group.member_removed',
  systemCreated: 'hierarchy.system.created',
  systemUpdated: 'hierarchy.system.updated',
  systemArchived: 'hierarchy.system.archived',
  deliveryProjectCreated: 'hierarchy.delivery_project.created',
  deliveryProjectUpdated: 'hierarchy.delivery_project.updated',
  deliveryProjectArchived: 'hierarchy.delivery_project.archived',
  deliveryProjectReopened: 'hierarchy.delivery_project.reopened',
  deliveryProjectDeleted: 'hierarchy.delivery_project.deleted',
  deliveryProjectMemberAdded: 'hierarchy.delivery_project.member_added',
  deliveryProjectMemberRemoved: 'hierarchy.delivery_project.member_removed',
  repositoryCreated: 'hierarchy.repository.created',
  repositoryRenamed: 'hierarchy.repository.renamed',
  repositoryArchived: 'hierarchy.repository.archived',
  repositoryMoved: 'hierarchy.repository.moved',
  assignmentRequested: 'hierarchy.assignment.requested',
  assignmentGrantVerified: 'hierarchy.assignment.grant_verified',
  assignmentGrantFailed: 'hierarchy.assignment.grant_failed',
  assignmentRevokeRequested: 'hierarchy.assignment.revoke_requested',
  assignmentRevokeVerified: 'hierarchy.assignment.revoke_verified',
  assignmentRevokeFailed: 'hierarchy.assignment.revoke_failed',
  assignmentDriftDetected: 'hierarchy.assignment.drift_detected',
  assignmentReconciled: 'hierarchy.assignment.reconciled',
  configurationVariableWritten: 'hierarchy.configuration.variable_written',
  configurationVariableDeleted: 'hierarchy.configuration.variable_deleted',
  configurationSecretWritten: 'hierarchy.configuration.secret_written',
  configurationSecretDeleted: 'hierarchy.configuration.secret_deleted',
} as const;
