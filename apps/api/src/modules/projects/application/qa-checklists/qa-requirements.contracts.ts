import type {
  QaChecklistVerificationType,
  QaOverviewDefectCounts,
  QaOverviewIteration,
  QaOverviewLatestRun,
  QaOverviewProjectCounts,
  QaOverviewPromotion,
  QaProgress,
  QaRequirement,
  QaRequirementItem,
  QaRequirementKind,
  QaRequirementList,
  QaRequirementProgressResult,
  QaRequirementSummary,
  QaRequirementTestCase,
  QaRequirementTestCategory,
  QaRequirementsOverview,
  QaStoryTestCases,
  QaRequirementsOverviewGroup,
} from '@alphaci/api-contracts';

export type {
  QaDeliveryProjectRef,
  QaProgress,
  QaProgressCounts,
  QaRequirementKind,
  QaVerificationStatusCounts,
} from '@alphaci/api-contracts';

export type RequirementItem = QaRequirementItem;
export type TestCase = QaRequirementTestCase;
export type TestCaseCategory = QaRequirementTestCategory;
export type Requirement = QaRequirement;
export type RequirementListResult = QaRequirementList;
export type RequirementProgressResult = QaRequirementProgressResult;
export type RequirementSummary = QaRequirementSummary;
export type OverviewDefectCounts = QaOverviewDefectCounts;
export type OverviewLatestRun = QaOverviewLatestRun;
export type OverviewProjectCounts = QaOverviewProjectCounts;
export type OverviewPromotion = QaOverviewPromotion;
export type OverviewIteration = QaOverviewIteration;
export type RequirementsOverviewGroup = QaRequirementsOverviewGroup;
export type RequirementsOverview = QaRequirementsOverview;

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

export type StoryTestCases = QaStoryTestCases;

export interface RequirementActorContext {
  userId: string;
  userLogin: string;
}

export interface RequirementItemInput {
  title: string;
  acceptanceCriteria?: string | null;
  verificationType?: QaChecklistVerificationType;
  testIdentifier?: string | null;
}
