import type { ChecklistVerificationType } from './checklist-types';
import type { IterationRef } from './iteration-types';
import type {
  QaAttachmentRef,
  QaRunAttachmentSettings,
} from './qa-attachment-types';
import type {
  QaAutomatedItemResult,
  QaRunAutomationResult,
} from './qa-automation-types';
import type {
  QaActor,
  QaDefectSeverity,
  QaFixRequest,
  QaRunItemStatus,
  QaRunStatus,
  QaRunSummaryCounts,
  QaSignoff,
} from './qa-run-types';
import type {
  RequirementItem,
  RequirementKind,
  RequirementProgress,
} from './requirement-types';
import type { RunTestCategory } from './test-case-types';

export type VerificationStatus = Exclude<QaRunItemStatus, 'in_progress'>;

export interface HeadStatusWire {
  projectId: string;
  repoFullName: string;
  runSha: string | null;
  currentSha: string | null;
  moved: boolean;
}

export interface ProjectQaRunPermissionsWire {
  canSetVerification: boolean;
  canSignOff: boolean;
  canReopen: boolean;
  canDispatch: boolean;
  canManageTestCases?: boolean;
  canRecordTestCases?: boolean;
  canAccept?: boolean;
}

export interface ProjectQaRunCurrentWire {
  run: unknown;
  heads: HeadStatusWire[];
  stale: boolean;
  requirementsChanged?: boolean;
}

export interface ProjectQaRunCreateWire {
  created: boolean;
  run: unknown;
}

export interface HeadStatus {
  projectId: string;
  repoFullName: string;
  runSha: string | null;
  currentSha: string | null;
  moved: boolean;
}

export interface ProjectQaRunItem {
  id: string;
  runId: string;
  position: number;
  title: string;
  acceptanceCriteria: string | null;
  requirementId: string | null;
  requirementName: string;
  requirementKind: RequirementKind;
  verificationType: ChecklistVerificationType;
  testIdentifier: string | null;
  status: QaRunItemStatus;
  notes: string | null;
  defectSeverity: QaDefectSeverity | null;
  reproductionSteps: string | null;
  fixRequest: QaFixRequest | null;
  verifiedBy: QaActor | null;
  verifiedAt: string | null;
  rowVersion: number | null;
  progress: RequirementProgress | null;
  sourceItemId: string | null;
  canUpdate: boolean | null;
  automated: QaAutomatedItemResult | null;
  attachmentCount: number | null;
  attachments: QaAttachmentRef[];
  testCategories: RunTestCategory[];
  poAcceptance: ProjectQaRunItemAcceptance;
}

export interface ProjectQaRunItemAcceptance {
  status: 'pending' | 'passed';
  acceptedBy: QaActor | null;
  acceptedAt: string | null;
}

export interface RepositoryAutomation {
  projectId: string;
  repoFullName: string;
  automation: QaRunAutomationResult;
}

export interface ProjectQaRunPermissionFlags {
  canSetVerification: boolean | null;
  canSignOff: boolean | null;
  canReopen: boolean | null;
  canDispatch: boolean | null;
  canManageTestCases: boolean | null;
  canRecordTestCases: boolean | null;
  canAccept: boolean | null;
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

export interface ProjectQaRun {
  id: string;
  deliveryProjectId: string;
  deliveryProjectName: string;
  status: QaRunStatus;
  createdBy: QaActor | null;
  createdAt: string | null;
  summary: QaRunSummaryCounts;
  signoff: QaSignoff | null;
  repositories: HeadStatus[];
  stale: boolean;
  requirementsChanged: boolean;
  items: ProjectQaRunItem[];
  permissions: ProjectQaRunPermissionFlags;
  automation: QaRunAutomationResult | null;
  automationByRepository: RepositoryAutomation[] | null;
  attachments: QaRunAttachmentSettings | null;
  iteration: IterationRef | null;
}

export interface ProjectDispatched {
  projectId: string;
  repoFullName: string;
  ref: string | null;
  headSha: string | null;
  targetsRunCommit: boolean | null;
}

export interface ProjectDispatchFailure {
  projectId: string;
  repoFullName: string;
  code: string | null;
  message: string;
}

export interface ProjectDispatchResult {
  dispatched: ProjectDispatched[];
  failed: ProjectDispatchFailure[];
}

export interface ProjectRunCurrent {
  run: ProjectQaRun | null;
  heads: HeadStatus[];
  stale: boolean;
  requirementsChanged: boolean;
}

export interface SetVerificationInput {
  status: VerificationStatus;
  expectedRowVersion: number;
  notes?: string | null;
  defectSeverity?: QaDefectSeverity | null;
  reproductionSteps?: string | null;
}

export interface PoAcceptanceInput {
  decision: 'passed' | 'failed';
  expectedRowVersion: number;
  notes?: string;
  defectSeverity?: QaDefectSeverity;
}

export interface ProjectRunGroup {
  key: string;
  requirementName: string;
  kind: RequirementKind;
  items: ProjectQaRunItem[];
}

export type MyItemsBucket = 'returned' | 'inProgress' | 'todo' | 'readyForQa';

export interface ProjectFeedItem {
  requirement: { id: string; name: string; kind: RequirementKind };
  item: RequirementItem;
  runId: string | null;
  runItem: ProjectQaRunItem | null;
}

export type ProjectMyItems = Record<MyItemsBucket, ProjectFeedItem[]>;
