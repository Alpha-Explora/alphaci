import type {
  ChecklistTargetPersona,
  ChecklistVerificationType,
} from '@/shared/api/contracts';

export type {
  ChecklistTargetPersona,
  ChecklistVerificationType,
} from '@/shared/api/contracts';

export interface QaChecklistItem {
  id: string;
  position: number;
  title: string;
  description: string | null;
  targetPersona: ChecklistTargetPersona;
  verificationType: ChecklistVerificationType;
  testIdentifier: string | null;
}

export interface QaChecklist {
  id: string;
  workspaceId: string;
  name: string;
  description: string | null;
  version: number;
  archivedAt: string | null;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
  items: QaChecklistItem[];
  kind?: unknown;
  deliveryProjectId?: unknown;
  legacyChecklistId?: unknown;
}

export interface QaChecklistListResponse {
  items: QaChecklist[];
  canManage: boolean;
}

export type ChecklistsStatus = 'loading' | 'ready' | 'error';
