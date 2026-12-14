import type { PlatformAppRole } from '#kernel/ports/platform-admin.port';

export function canPromoteRelease(
  role: PlatformAppRole | null | undefined,
  destinationRole: 'production' | 'non_production',
): boolean {
  return (
    role === 'admin' ||
    role === 'lead' ||
    (role === 'member' && destinationRole === 'non_production')
  );
}
