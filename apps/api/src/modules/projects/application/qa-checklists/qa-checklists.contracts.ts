import type {
  BacklogPriority,
  QaChecklistTargetPersona,
  QaChecklistVerificationType,
  TodoPerson,
} from '@alphaci/api-contracts';

export type {
  QaChecklistTargetPersona,
  QaChecklistVerificationType,
} from '@alphaci/api-contracts';

export interface QaChecklistItem {
  id: string;
  position: number;
  title: string;
  description: string | null;
  targetPersona: QaChecklistTargetPersona;
  verificationType: QaChecklistVerificationType;
  testIdentifier: string | null;
  acceptanceCriteria: string | null;
  progress: 'todo' | 'in_progress' | 'done';
}

export interface QaChecklistItemInput {
  title: string;
  description?: string | null;
  targetPersona: QaChecklistTargetPersona;
  verificationType: QaChecklistVerificationType;
  testIdentifier?: string | null;
  acceptanceCriteria?: string | null;
  dueDate?: string | null;
  priority?: BacklogPriority | null;
  assignee?: TodoPerson | null;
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
  kind: 'functional' | 'system';
  deliveryProjectId: string | null;
  legacyChecklistId: string | null;
}

export const QA_CHECKLIST_MAX_ITEMS = 200;
