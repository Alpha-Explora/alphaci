import type { PlatformAppRole } from '#kernel/ports/platform-admin.port';

const VISUAL_APPROVER_ROLES: readonly PlatformAppRole[] = [
  'member',
  'lead',
  'admin',
];

export function canApproveVisualBaseline(
  role: PlatformAppRole | null | undefined,
): boolean {
  return role != null && VISUAL_APPROVER_ROLES.includes(role);
}
