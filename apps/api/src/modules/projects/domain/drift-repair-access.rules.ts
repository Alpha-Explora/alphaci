import type { PlatformAppRole } from '#kernel/ports/platform-admin.port';

export function canRepairBranchProtection(role: PlatformAppRole): boolean {
  return role === 'lead' || role === 'admin';
}
