import type { CiTestCase } from '#kernel/ports/ci-stage-results.port';

import type { ProjectIterationRef } from '../qa-checklists/project-iterations.contracts';
import type {
  QaChecklistTargetPersona,
  QaChecklistVerificationType,
} from '../qa-checklists/qa-checklists.contracts';
import type {
  QaVerificationStatusCounts,
  RequirementItem,
} from '../qa-checklists/qa-requirements.contracts';

export type QaRunItemStatus =
  | 'pending'
  | 'in_progress'
  | 'passed'
  | 'failed'
  | 'blocked'
  | 'returned_to_dev';

export type QaDefectSeverity = 'blocker' | 'major' | 'minor';

export type QaVerdict = 'APPROVED' | 'REJECTED' | 'CONDITIONAL';

export type QaRunStatus = 'open' | 'signed_off';

export type QaCommitSource = 'deployment' | 'branch_head';

export interface QaActor {
  id: string;
  login: string;
}

export interface QaRunActorContext {
  userId: string;
  userLogin: string;
  oauthToken: string | null;
}

export interface QaRunItemFixRequest {
  requestedAt: string;
  requestedBy: QaActor;
  note: string | null;
}

export interface QaRunItemPrevious {
  runId: string;
  commitSha: string | null;
  status: QaRunItemStatus;
}

export type QaAutomationStage = 'quality' | 'verify';

export type QaAutomationRunStatus =
  'success' | 'failure' | 'running' | 'cancelled';

export interface QaAutomationFailure {
  name: string;
  message: string;
}

export interface QaAutomationTestResults {
  total: number;
  passed: number;
  failed: number;
  failures: QaAutomationFailure[];
  failuresTruncated: boolean;
  passes?: string[];
  cases?: CiTestCase[];
}

export interface QaStageAutomation {
  stage: QaAutomationStage;
  status: QaAutomationRunStatus;
  runId: number;
  runUrl: string;
  reportedAt: string;
  tests: QaAutomationTestResults | null;
}

export interface QaRunAutomation {
  verify: QaStageAutomation | null;
  quality: QaStageAutomation | null;
}

export type QaAutomationSource = 'playwright' | 'unit_test' | 'bruno';

export type QaAutomationItemStatus =
  'passed' | 'failed' | 'unknown' | 'not_run' | 'unlinked';

export type QaAutomationScope = 'spec' | 'suite' | 'stage';

export interface QaAutomatedResult {
  source: QaAutomationSource;
  stage: QaAutomationStage;
  status: QaAutomationItemStatus;
  scope: QaAutomationScope;
  matchedSpec: string | null;
  failure: QaAutomationFailure | null;
  runId: number | null;
  runUrl: string | null;
  reportedAt: string | null;
  inferred?: boolean;
}

export interface QaRunItem {
  id: string;
  runId: string;
  position: number;
  title: string;
  description: string | null;
  targetPersona: QaChecklistTargetPersona;
  verificationType: QaChecklistVerificationType;
  testIdentifier: string | null;
  status: QaRunItemStatus;
  notes: string | null;
  defectSeverity: QaDefectSeverity | null;
  reproductionSteps: string | null;
  fixRequest: QaRunItemFixRequest | null;
  verifiedBy: QaActor | null;
  verifiedAt: string | null;
  rowVersion: number;
  canUpdate: boolean;
  previous: QaRunItemPrevious | null;
  automated: QaAutomatedResult | null;
}

export interface QaSignoff {
  id: string;
  verdict: QaVerdict;
  summary: string | null;
  conditions: string | null;
  signedBy: QaActor;
  signedAt: string;
}

export interface QaRunSummaryCounts {
  total: number;
  byStatus: Record<QaRunItemStatus, number>;
  openDefects: number;
  blockers: number;
}

export interface QaRunPermissions {
  canUpdateItems: boolean;
  canReturnToDev: boolean;
  canRequestRetest: boolean;
  canSignOff: boolean;
  canReopen: boolean;
}

export interface QaRunListItem {
  id: string;
  scope: 'repository';
  legacy: true;
  projectId: string;
  checklistId: string | null;
  checklistName: string;
  checklistVersion: number;
  branch: string;
  commitSha: string;
  commitSource: QaCommitSource;
  status: QaRunStatus;
  createdBy: QaActor;
  createdAt: string;
  updatedAt: string;
  summary: QaRunSummaryCounts;
  signoff: QaSignoff | null;
}

export interface QaRun extends QaRunListItem {
  items: QaRunItem[];
  permissions: QaRunPermissions;
  automation: QaRunAutomation;
}

export interface QaReturnedItem {
  runId: string;
  branch: string;
  commitSha: string;
  checklistName: string;
  item: QaRunItem;
}

export interface QaDeveloperItem {
  runId: string;
  branch: string;
  commitSha: string;
  checklistName: string;
  item: QaRunItem;
}

export interface QaMyItems {
  returned: QaReturnedItem[];
  developerItems: QaDeveloperItem[];
}

export const QA_RUN_ITEM_STATUSES: readonly QaRunItemStatus[] = [
  'pending',
  'in_progress',
  'passed',
  'failed',
  'blocked',
  'returned_to_dev',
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
  'returned_to_dev',
];

export const QA_RUNS_LIST_DEFAULT_LIMIT = 20;
export const QA_RUNS_LIST_MAX_LIMIT = 100;

export type QaProjectVerificationStatus =
  'pending' | 'passed' | 'failed' | 'blocked' | 'returned_to_dev';

export const QA_PROJECT_VERIFICATION_STATUSES: readonly QaProjectVerificationStatus[] =
  ['pending', 'passed', 'failed'];

export type { QaVerificationStatusCounts };

export interface QaHeadStatus {
  projectId: string;
  repoFullName: string;
  runSha: string | null;
  currentSha: string | null;
  moved: boolean;
}

export interface ProjectQaRunItem extends QaRunItem {
  sourceItemId: string | null;
  requirementId: string | null;
  requirementName: string | null;
  requirementKind: 'functional' | 'system' | null;
  acceptanceCriteria: string | null;
  progress: 'todo' | 'in_progress' | 'done' | null;
  attachmentCount: number;
  attachments?: QaRunItemAttachmentRef[];
  testCategories?: ProjectQaRunTestCategory[];
  poAcceptance?: ProjectQaRunItemAcceptance;
}

export interface ProjectQaRunItemAcceptance {
  status: 'pending' | 'passed';
  acceptedBy: QaActor | null;
  acceptedAt: string | null;
}

export type QaTestCaseStatus =
  'pending' | 'passed' | 'failed' | 'blocked' | 'not_applicable';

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

export interface ProjectQaRunTestCase {
  id: string;
  sourceTestCaseId: string | null;
  position: number;
  title: string;
  expectedResult: string | null;
  status: QaTestCaseStatus;
  notes: string | null;
  verifiedBy: QaActor | null;
  verifiedAt: string | null;
  rowVersion: number;
  definitionRowVersion: number | null;
}

export interface ProjectQaRunTestCategory {
  id: string | null;
  name: string;
  rowVersion: number | null;
  testCases: ProjectQaRunTestCase[];
}

export type QaAttachmentKind = 'evidence' | 'fix_proof' | 'automated';

export type QaAttachmentSource = 'capture' | 'paste' | 'upload' | 'playwright';

export type QaAttachmentContentTypeName =
  'image/png' | 'image/jpeg' | 'image/webp';

export interface QaRunItemAttachmentRef {
  id: string;
  caption: string | null;
  kind: QaAttachmentKind;
  contentType: QaAttachmentContentTypeName;
}

export interface QaAttachment {
  id: string;
  runId: string;
  runItemId: string;
  kind: QaAttachmentKind;
  contentType: QaAttachmentContentTypeName;
  byteSize: number;
  width: number;
  height: number;
  caption: string | null;
  source: QaAttachmentSource;
  testTitle: string | null;
  createdByLogin: string | null;
  createdAt: string;
  url: string;
  urlExpiresAt: string;
  canDelete: boolean;
}

export interface QaAttachmentList {
  items: QaAttachment[];
}

export interface QaRunAttachmentsState {
  enabled: boolean;
  canAdd: boolean;
}

export interface ProjectQaRunPermissions {
  canSetVerification: boolean;
  canSignOff: boolean;
  canReopen: boolean;
  canDispatch: boolean;
  canManageTestCases: boolean;
  canRecordTestCases: boolean;
  canAccept: boolean;
}

export interface ProjectQaRunListItem {
  id: string;
  scope: 'project';
  deliveryProjectId: string;
  deliveryProjectName: string;
  iteration?: ProjectIterationRef | null;
  branch: string;
  status: QaRunStatus;
  createdBy: QaActor;
  createdAt: string;
  updatedAt: string;
  summary: QaRunSummaryCounts;
  signoff: QaSignoff | null;
}

export interface ProjectQaRun extends ProjectQaRunListItem {
  repositories: QaHeadStatus[];
  stale: boolean;
  requirementsChanged: boolean;
  items: ProjectQaRunItem[];
  permissions: ProjectQaRunPermissions;
  attachments: QaRunAttachmentsState;
  automation: QaRunAutomation;
  automationByRepository: Array<{
    projectId: string;
    repoFullName: string;
    automation: QaRunAutomation;
  }>;
}

export interface ProjectQaCurrentRun {
  run: ProjectQaRun | null;
  heads: QaHeadStatus[];
  stale: boolean;
}

export interface QaProjectRunsPage {
  runs: ProjectQaRunListItem[];
  next: string | null;
}

export interface QaMyItemsFeedItem {
  requirement: {
    id: string;
    name: string;
    kind: 'functional' | 'system';
  };
  item: RequirementItem;
  runId: string | null;
  runItem: ProjectQaRunItem | null;
}

export interface ProjectMyQaItems {
  returned: QaMyItemsFeedItem[];
  inProgress: QaMyItemsFeedItem[];
  todo: QaMyItemsFeedItem[];
  readyForQa: QaMyItemsFeedItem[];
}

export const QA_PROJECT_RUN_BRANCH = 'uat';
