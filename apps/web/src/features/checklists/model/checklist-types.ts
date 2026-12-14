export type ChecklistTargetPersona = 'developer' | 'qa' | 'all';

export type ChecklistVerificationType =
  'manual' | 'playwright' | 'unit_test' | 'bruno';

export interface QaChecklistItem {
  id: string;
  position: number;
  title: string;
  description: string | null;
  targetPersona: ChecklistTargetPersona;
  verificationType: ChecklistVerificationType;
  testIdentifier: string | null;
}

export interface QaChecklistItemInput {
  title: string;
  description?: string | null;
  targetPersona: ChecklistTargetPersona;
  verificationType: ChecklistVerificationType;
  testIdentifier?: string | null;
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
  sharedProjectIds: string[];
  kind?: unknown;
  deliveryProjectId?: unknown;
  legacyChecklistId?: unknown;
}

export interface QaChecklistListResponse {
  items: QaChecklist[];
  canManage: boolean;
}

export interface CreateQaChecklistInput {
  name: string;
  description?: string | null;
  items?: QaChecklistItemInput[];
}

export interface UpdateQaChecklistInput {
  expectedVersion: number;
  name?: string;
  description?: string | null;
}

export interface ChecklistShareTarget {
  id: string;
  name: string;
  detail?: string | null;
}

export type ChecklistsStatus = 'loading' | 'ready' | 'error';

export interface ChecklistItemDraft {
  key: string;
  title: string;
  description: string;
  targetPersona: ChecklistTargetPersona;
  verificationType: ChecklistVerificationType;
  testIdentifier: string;
}

export interface ChecklistDraft {
  name: string;
  description: string;
  items: ChecklistItemDraft[];
}

export interface ChecklistDraftValidation {
  valid: boolean;
  nameError: string | null;
  itemErrors: Record<string, string>;
}
