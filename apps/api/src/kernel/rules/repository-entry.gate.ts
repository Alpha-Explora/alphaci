import type { PlatformAppRole } from '#kernel/ports/platform-admin.port';
import {
  repositoryCreateForbidden,
  repositoryImportForbidden,
} from './persona-access.errors';
import {
  canCreateRepository,
  canImportRepository,
} from './persona-access.rules';

export type RepositoryEntry = 'create' | 'import';

export function assertMayAddRepository(
  role: PlatformAppRole,
  entry: RepositoryEntry,
): void {
  if (entry === 'import') {
    if (!canImportRepository(role)) throw repositoryImportForbidden();
    return;
  }
  if (!canCreateRepository(role)) throw repositoryCreateForbidden();
}
