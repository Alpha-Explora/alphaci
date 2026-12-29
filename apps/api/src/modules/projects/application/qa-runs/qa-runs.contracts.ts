import type {
  QaDefectSeverity,
  QaRunItemStatus,
  QaTestCaseStatus,
  QaVerdict,
} from '@alphaci/api-contracts';

export type {
  ProjectMyQaItems,
  ProjectQaCurrentRun,
  ProjectQaRun,
  ProjectQaRunItem,
  ProjectQaRunItemAcceptance,
  ProjectQaRunListItem,
  ProjectQaRunPermissions,
  ProjectQaRunTestCase,
  ProjectQaRunTestCategory,
  QaActor,
  QaAttachment,
  QaAttachmentContentTypeName,
  QaAttachmentKind,
  QaAttachmentList,
  QaAttachmentSource,
  QaAutomatedResult,
  QaAutomationDispatchFailure,
  QaAutomationDispatchFailureCode,
  QaAutomationDispatchResult,
  QaAutomationFailure,
  QaAutomationItemStatus,
  QaAutomationRunStatus,
  QaAutomationScope,
  QaAutomationSource,
  QaAutomationStage,
  QaAutomationTestResults,
  QaCommitSource,
  QaDefectSeverity,
  QaHeadStatus,
  QaMyItemsFeedItem,
  QaProjectDispatchResult,
  QaProjectRunsPage,
  QaRunAttachmentsState,
  QaRunAutomation,
  QaRunItem,
  QaRunItemAttachmentRef,
  QaRunItemFixRequest,
  QaRunItemPrevious,
  QaRunItemStatus,
  QaRunStatus,
  QaRunSummaryCounts,
  QaSignoff,
  QaStageAutomation,
  QaTestCaseStatus,
  QaVerdict,
} from '@alphaci/api-contracts';

import type { QaVerificationStatusCounts } from '../qa-checklists/qa-requirements.contracts';

export interface QaRunActorContext {
  userId: string;
  userLogin: string;
  userName?: string | undefined;
  oauthToken: string | null;
}

export const QA_RUN_ITEM_STATUSES: readonly QaRunItemStatus[] = [
  'pending',
  'passed',
  'failed',
  'blocked',
];

export const QA_DEFECT_SEVERITIES: readonly QaDefectSeverity[] = [
  'blocker',
  'major',
  'minor',
];

export const QA_VERDICTS: readonly QaVerdict[] = [
  'APPROVED',
  'REJECTED',
  'CONDITIONAL',
];

export const QA_OPEN_DEFECT_STATUSES: readonly QaRunItemStatus[] = [
  'failed',
  'blocked',
];

export const QA_RUNS_LIST_DEFAULT_LIMIT = 20;
export const QA_RUNS_LIST_MAX_LIMIT = 100;

export type QaProjectVerificationStatus = QaRunItemStatus;

export const QA_PROJECT_VERIFICATION_STATUSES: readonly QaProjectVerificationStatus[] =
  ['pending', 'passed', 'failed'];

export type { QaVerificationStatusCounts };

export const QA_TEST_CASE_STATUSES: readonly QaTestCaseStatus[] = [
  'pending',
  'passed',
  'failed',
  'blocked',
  'not_applicable',
];

export const QA_SETTABLE_TEST_CASE_STATUSES: readonly QaTestCaseStatus[] = [
  'pending',
  'passed',
  'failed',
];

export const QA_OPEN_TEST_CASE_STATUSES: readonly QaTestCaseStatus[] = [
  'pending',
  'failed',
  'blocked',
];

export const QA_PROJECT_RUN_BRANCH = 'uat';
