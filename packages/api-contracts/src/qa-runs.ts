import type { TestCase } from './ci-runs.js';
import type { ProjectIterationRef } from './qa-iterations.js';
import type { QaHeadStatus, QaVerdict } from './qa-promotion.js';
import type {
  QaActor,
  QaChecklistTargetPersona,
  QaChecklistVerificationType,
  QaRequirementItem,
  QaRunStatus,
} from './qa-requirements.js';

export type QaRunItemStatus = 'pending' | 'passed' | 'failed' | 'blocked';

export type QaDefectSeverity = 'blocker' | 'major' | 'minor';

export type QaCommitSource = 'deployment' | 'branch_head';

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
  cases?: TestCase[];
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

export interface ProjectQaRunItem extends QaRunItem {
  sourceItemId: string | null;
  requirementId: string | null;
  requirementName: string | null;
  requirementKind: 'functional' | 'system' | null;
  acceptanceCriteria: string | null;
  progress: 'todo' | 'in_progress' | 'done' | null;
  attachmentCount: number;
  attachments?: QaRunItemAttachmentRef[];
  testCategories: ProjectQaRunTestCategory[];
  poAcceptance: ProjectQaRunItemAcceptance;
}

export interface ProjectQaRunItemAcceptance {
  status: 'pending' | 'passed';
  acceptedBy: QaActor | null;
  acceptedAt: string | null;
}

export type QaTestCaseStatus =
  'pending' | 'passed' | 'failed' | 'blocked' | 'not_applicable';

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
  iteration: ProjectIterationRef | null;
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
  item: QaRequirementItem;
  runId: string | null;
  runItem: ProjectQaRunItem | null;
}

export interface ProjectMyQaItems {
  returned: QaMyItemsFeedItem[];
  inProgress: QaMyItemsFeedItem[];
  todo: QaMyItemsFeedItem[];
  readyForQa: QaMyItemsFeedItem[];
}

export interface QaAutomationDispatchResult {
  projectId: string;
  repoFullName: string;
  workflowFile: string;
  ref: string;
  headSha: string;
  targetsRunCommit: boolean;
}

export type QaAutomationDispatchFailureCode =
  'GITHUB_REAUTH' | 'VERIFY_WORKFLOW_MISSING' | 'DISPATCH_REFUSED';

export interface QaAutomationDispatchFailure {
  projectId: string;
  repoFullName: string;
  code: QaAutomationDispatchFailureCode;
  message: string;
}

export interface QaProjectDispatchResult {
  dispatched: QaAutomationDispatchResult[];
  failed: QaAutomationDispatchFailure[];
}
