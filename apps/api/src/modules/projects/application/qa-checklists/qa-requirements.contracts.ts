import type { QaChecklistVerificationType } from './qa-checklists.contracts';
import type { BacklogPriority } from '../../domain/backlog-schedule.rules';

export type QaRequirementKind = 'functional' | 'system';

export type QaProgress = 'todo' | 'in_progress' | 'done';

export const QA_REQUIREMENT_KINDS: readonly QaRequirementKind[] = [
  'functional',
  'system',
];

export const QA_PROGRESS_VALUES: readonly QaProgress[] = [
  'todo',
  'in_progress',
  'done',
];

export const QA_REQUIREMENT_MAX_ITEMS = 200;
export const QA_REQUIREMENT_DESCRIPTION_MAX_LENGTH = 4000;
export const QA_REQUIREMENT_BATCH_MAX = 20;
export const QA_TEST_CATEGORIES_MAX = 30;
export const QA_TEST_CASES_PER_CATEGORY_MAX = 100;

export interface QaVerificationStatusCounts {
  pending: number;
  passed: number;
  failed: number;
  blocked: number;
  returned_to_dev: number;
}

export interface QaProgressCounts {
  todo: number;
  in_progress: number;
  done: number;
}

export interface RequirementItem {
  id: string;
  position: number;
  title: string;
  acceptanceCriteria: string | null;
  verificationType: QaChecklistVerificationType;
  testIdentifier: string | null;
  progress: QaProgress;
  progressBy: { id: string; login: string } | null;
  progressAt: string | null;
  rowVersion: number;
  canSetProgress: boolean;
  testCategories: TestCaseCategory[];
  dueDate?: string | null;
  priority?: BacklogPriority | null;
}

export interface TestCase {
  id: string;
  position: number;
  title: string;
  expectedResult: string | null;
  rowVersion: number;
}

export interface TestCaseCategory {
  id: string;
  position: number;
  name: string;
  rowVersion: number;
  testCases: TestCase[];
}

export interface StoryTestCases {
  itemId: string;
  testCategories: TestCaseCategory[];
}

export interface Requirement {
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
  items: RequirementItem[];
  progressCounts: QaProgressCounts;
}

export interface QaDeliveryProjectRef {
  id: string;
  name: string;
  groupId: string;
}

export interface RequirementListResult {
  deliveryProject: QaDeliveryProjectRef;
  requirements: Requirement[];
  permissions: {
    canManage: boolean;
    canSetProgress: boolean;
    canManageTestCases: boolean;
  };
}

export interface RequirementProgressResult {
  item: RequirementItem;
  readyForQaNotified: boolean;
}

export interface RequirementSummary {
  id: string;
  kind: QaRequirementKind;
  name: string;
  itemCount: number;
  progressCounts: QaProgressCounts;
  verification: QaVerificationStatusCounts | null;
  latestRunStatus: 'open' | 'signed_off' | null;
  archivedAt: string | null;
}

export interface OverviewDefectCounts {
  blocker: number;
  major: number;
  minor: number;
  unrated: number;
}

export interface OverviewLatestRun {
  id: string;
  status: 'open' | 'signed_off';
  createdAt: string;
  verdict: 'APPROVED' | 'REJECTED' | 'CONDITIONAL' | null;
  signedOffAt: string | null;
  signedOffBy: string | null;
}

export interface OverviewProjectCounts {
  readyForQa: number;
  openDefects: OverviewDefectCounts;
  members: { developer: number; qa: number };
}

export interface OverviewPromotion {
  mergedRepositories: number;
  totalRepositories: number;
  lastMergedAt: string | null;
}

export interface OverviewIteration {
  number: number;
  status: 'active' | 'delivered';
  deliveredAt: string | null;
}

export interface RequirementsOverviewGroup {
  deliveryProject: { id: string; name: string };
  requirements: RequirementSummary[];
  latestRun: OverviewLatestRun | null;
  counts: OverviewProjectCounts;
  promotion: OverviewPromotion | null;
  iteration: OverviewIteration | null;
  viewerMembership: 'developer' | 'qa' | null;
}

export interface RequirementsOverview {
  groups: RequirementsOverviewGroup[];
  unassigned: RequirementSummary[];
  permissions: { canManage: boolean };
}

export interface RequirementItemInput {
  title: string;
  acceptanceCriteria?: string | null;
  verificationType?: QaChecklistVerificationType;
  testIdentifier?: string | null;
}
