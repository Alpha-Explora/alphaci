import type {
  BacklogPriority,
  ChecklistVerificationType,
  ProgressCounts,
  RequirementKind,
  RequirementProgress,
} from '@/shared/api/contracts';

import type { QaActor } from './qa-run-types';
import type { TestCategoryDefinition } from './test-case-types';

export type {
  BacklogPriority,
  ProgressCounts,
  ProjectRequirementsResponseWire,
  RequirementBatchWire,
  RequirementItemWire,
  RequirementKind,
  RequirementProgress,
  RequirementWire,
  SetProgressResponseWire,
} from '@/shared/api/contracts';

export interface RequirementItem {
  id: string;
  requirementId: string;
  position: number;
  title: string;
  acceptanceCriteria: string | null;
  verificationType: ChecklistVerificationType;
  testIdentifier: string | null;
  progress: RequirementProgress;
  progressBy: QaActor | null;
  progressAt: string | null;
  rowVersion: number;
  canSetProgress: boolean;
  testCategories: TestCategoryDefinition[];
  dueDate?: string | null;
  priority?: BacklogPriority | null;
}

export interface Requirement {
  id: string;
  kind: RequirementKind;
  deliveryProjectId: string | null;
  workspaceId: string;
  name: string;
  description: string | null;
  version: number;
  archivedAt: string | null;
  createdAt: string;
  updatedAt: string;
  legacyChecklistId: string | null;
  items: RequirementItem[];
  progressCounts: ProgressCounts;
}

export interface RequirementPermissionFlags {
  canManage: boolean;
  canSetProgress: boolean;
}

export interface ProjectRequirements {
  deliveryProject: { id: string; name: string; groupId: string };
  requirements: Requirement[];
  permissions: RequirementPermissionFlags;
}

export interface SetProgressResult {
  item: RequirementItem;
  readyForQaNotified: boolean;
}

export interface RequirementItemInput {
  title: string;
  acceptanceCriteria?: string | null;
  verificationType?: ChecklistVerificationType;
  testIdentifier?: string | null;
}

export interface CreateRequirementInput {
  kind: RequirementKind;
  name: string;
  description?: string | null;
  items?: RequirementItemInput[];
}

export type BatchRequirementInput = Omit<CreateRequirementInput, 'kind'>;

export interface CreateRequirementBatchInput {
  kind: RequirementKind;
  requirements: BatchRequirementInput[];
}

export interface UpdateRequirementInput {
  expectedVersion: number;
  name?: string;
  description?: string | null;
}

export interface UpdateRequirementItemInput {
  expectedRowVersion: number;
  title?: string;
  acceptanceCriteria?: string | null;
  verificationType?: ChecklistVerificationType;
  testIdentifier?: string | null;
}

export interface SetProgressInput {
  progress: RequirementProgress;
  expectedRowVersion: number;
  note?: string;
}

export interface RequirementDraft {
  name: string;
  description: string;
  stories: string[];
}

export interface RequirementCardDraft extends RequirementDraft {
  key: string;
}

export interface RequirementItemDraft {
  title: string;
  acceptanceCriteria: string;
  verificationType: ChecklistVerificationType;
  testIdentifier: string;
}

export type RequirementsStatus = 'loading' | 'ready' | 'error';
