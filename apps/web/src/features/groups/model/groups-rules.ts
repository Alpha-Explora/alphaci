export {
  GROUP_ROLE_LABELS,
  isGlobalCreatorRole,
  isGroupManagerRole,
  memberRoleLabel,
} from '@/features/groups/data/hierarchy-contracts';

export function projectStatusLabel(status: string): string {
  return status === 'connected' ? 'Pipeline not set up' : status;
}

export function projectStatusVariant(status: string): string {
  if (status === 'connected') return 'connected';
  if (status === 'provisioned') return 'provisioned';
  if (status === 'provisioning' || status === 'pending') return 'provisioning';
  return 'failed';
}

export function repoShortName(repoFullName: string): string {
  return repoFullName.split('/')[1] ?? repoFullName;
}

export function groupDisplayName(
  group: { name: string } | null | undefined,
): string {
  return group?.name ?? 'Group';
}

export function shouldShowAssignmentReconcile(
  canManage: boolean,
  assignmentStatus: string,
  syncState: string | undefined,
): boolean {
  if (!canManage) return false;
  if (assignmentStatus === 'failed') return true;
  return syncState === 'failed' || syncState === 'drift_detected';
}

export function isAccessNotGranted(
  githubSyncLive: boolean,
  assignmentStatus: string,
): boolean {
  if (githubSyncLive) return false;
  return assignmentStatus === 'pending' || assignmentStatus === 'active';
}

export function shouldShowAssignmentRevoke(
  canManage: boolean,
  desiredState: string,
  assignmentStatus: string,
): boolean {
  if (!canManage) return false;
  if (desiredState !== 'assigned') return false;
  return assignmentStatus !== 'revoked';
}
