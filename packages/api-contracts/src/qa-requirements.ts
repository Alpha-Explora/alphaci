import type { BoardStage } from './project-board.js';
import type { BacklogPriority } from './project-todos.js';
import type { QaVerdict } from './qa-promotion.js';

export type QaChecklistTargetPersona = 'developer' | 'qa' | 'all';

export type QaChecklistVerificationType =
  'manual' | 'playwright' | 'unit_test' | 'bruno';

export type QaRequirementKind = 'functional' | 'system';

export type QaProgress = 'todo' | 'in_progress' | 'done';

export type QaRunStatus = 'open' | 'signed_off';

export interface QaActor {
  id: string;
  login: string;
}

export interface QaProgressCounts {
  todo: number;
  in_progress: number;
  done: number;
}

export interface QaVerificationStatusCounts {
  pending: number;
  passed: number;
  failed: number;
  blocked: number;
}

export interface QaRequirementTestCase {
  id: string;
  position: number;
  title: string;
  expectedResult: string | null;
  rowVersion: number;
}

export interface QaRequirementTestCategory {
  id: string;
  position: number;
  name: string;
  rowVersion: number;
  testCases: QaRequirementTestCase[];
}

export interface QaStoryTestCases {
  itemId: string;
  testCategories: QaRequirementTestCategory[];
}

export interface QaRequirementItem {
  id: string;
  position: number;
  title: string;
  acceptanceCriteria: string | null;
  verificationType: QaChecklistVerificationType;
  testIdentifier: string | null;
  progress: QaProgress;
  progressBy: QaActor | null;
  progressAt: string | null;
  rowVersion: number;
  canSetProgress: boolean;
  testCategories: QaRequirementTestCategory[];
  dueDate?: string | null;
  priority?: BacklogPriority | null;
}

export interface QaRequirement {
  id: string;
  kind: QaRequirementKind;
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
  items: QaRequirementItem[];
  progressCounts: QaProgressCounts;
}

export interface QaDeliveryProjectRef {
  id: string;
  name: string;
  groupId: string;
}

export interface QaRequirementList {
  deliveryProject: QaDeliveryProjectRef;
  requirements: QaRequirement[];
  permissions: {
    canManage: boolean;
    canSetProgress: boolean;
    canManageTestCases: boolean;
  };
}

export interface QaRequirementBatch {
  requirements: QaRequirement[];
}

export interface UpdateStoryRequest {
  expectedRowVersion?: number;
  title?: string;
  acceptanceCriteria?: string | null;
  verificationType?: QaChecklistVerificationType;
  testIdentifier?: string | null;
  dueDate?: string | null;
  priority?: BacklogPriority | null;
  progress?: QaProgress;
  note?: string | null;
  columnId?: string;
  assigneeId?: string | null;
}

export interface QaRequirementSummary {
  id: string;
  kind: QaRequirementKind;
  name: string;
  itemCount: number;
  progressCounts: QaProgressCounts;
  verification: QaVerificationStatusCounts | null;
  latestRunStatus: QaRunStatus | null;
  archivedAt: string | null;
}

export interface QaOverviewDefectCounts {
  blocker: number;
  major: number;
  minor: number;
  unrated: number;
}

export interface QaOverviewLatestRun {
  id: string;
  status: QaRunStatus;
  createdAt: string;
  verdict: QaVerdict | null;
  signedOffAt: string | null;
  signedOffBy: string | null;
}

export type QaOverviewBoardCounts = Record<BoardStage, number>;

export interface QaOverviewProjectCounts {
  board: QaOverviewBoardCounts;
  readyForQa: number;
  openDefects: QaOverviewDefectCounts;
  members: { developer: number; qa: number };
}

export interface QaOverviewPromotion {
  mergedRepositories: number;
  totalRepositories: number;
  lastMergedAt: string | null;
}

export interface QaOverviewIteration {
  number: number;
  status: 'active' | 'delivered';
  deliveredAt: string | null;
}

export type QaOverviewMembership = 'developer' | 'qa';

export interface QaRequirementsOverviewGroup {
  deliveryProject: { id: string; name: string };
  requirements: QaRequirementSummary[];
  latestRun: QaOverviewLatestRun | null;
  counts: QaOverviewProjectCounts;
  promotion: QaOverviewPromotion | null;
  iteration: QaOverviewIteration | null;
  viewerMembership: QaOverviewMembership | null;
}

export interface QaRequirementsOverview {
  groups: QaRequirementsOverviewGroup[];
  permissions: { canManage: boolean };
}
