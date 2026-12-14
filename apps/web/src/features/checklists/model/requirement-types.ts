import type { ChecklistVerificationType } from './checklist-types';
import type { QaActor } from './qa-run-types';
import type { TestCategoryDefinition } from './test-case-types';

export type RequirementKind = 'functional' | 'system';

export type RequirementProgress = 'todo' | 'in_progress' | 'done';

export type BacklogPriority = 'low' | 'medium' | 'high' | 'urgent';

export interface ProgressCounts {
  todo: number;
  in_progress: number;
  done: number;
}

export interface RequirementItemWire {
  id: string;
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
  testCategories?: TestCategoryDefinition[];
}

export interface RequirementWire {
  id: string;
  kind: RequirementKind;
  deliveryProjectId: string | null;
  workspaceId: string;
  name: string;
  description: string | null;
  version: number;
  archivedAt: string | null;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
  legacyChecklistId: string | null;
  items: RequirementItemWire[];
  progressCounts: ProgressCounts;
}

export interface ProjectRequirementsResponseWire {
  deliveryProject: { id: string; name: string; groupId: string };
  requirements: RequirementWire[];
  permissions: { canManage: boolean; canSetProgress: boolean };
}

export interface SetProgressResponseWire {
  item: RequirementItemWire;
  readyForQaNotified: boolean;
}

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
  rowVersion: number | null;
  canSetProgress: boolean | null;
  testCategories: TestCategoryDefinition[];
  dueDate?: string | null;
  priority?: BacklogPriority | null;
}

export interface Requirement {
  id: string;
  kind: RequirementKind;
  deliveryProjectId: string | null;
  workspaceId: string | null;
  name: string;
  description: string | null;
  version: number | null;
  archivedAt: string | null;
  createdAt: string | null;
  updatedAt: string | null;
  legacyChecklistId: string | null;
  items: RequirementItem[];
  progressCounts: ProgressCounts;
}

export interface RequirementPermissionFlags {
  canManage: boolean | null;
  canSetProgress: boolean | null;
}

export interface ProjectRequirements {
  deliveryProject: { id: string; name: string; groupId: string | null } | null;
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

export type RequirementsStatus = 'loading' | 'ready' | 'error' | 'unavailable';
