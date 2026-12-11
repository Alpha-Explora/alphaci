import type { LifecycleStatus } from './groups.js';

export interface DeliveryProject {
  id: string;
  systemId: string;
  groupId: string;
  name: string;
  description: string | null;
  managerId: string | null;
  status: LifecycleStatus;
  archivedAt: string | null;
  createdAt: string;
  updatedAt: string;
  repositoryCount: number;
  canAccessQa?: boolean | undefined;
}
