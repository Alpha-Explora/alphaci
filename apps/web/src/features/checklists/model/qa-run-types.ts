import type {
  ChecklistTargetPersona,
  ChecklistVerificationType,
} from './checklist-types';
import type { QaAutomatedResultWire } from './qa-automation-types';

export type QaRunItemStatus =
  | 'pending'
  | 'in_progress'
  | 'passed'
  | 'failed'
  | 'blocked'
  | 'returned_to_dev';

export type QaDefectSeverity = 'blocker' | 'major' | 'minor';

export type QaVerdict = 'APPROVED' | 'REJECTED' | 'CONDITIONAL';

export type QaCommitSource = 'deployment' | 'branch_head';

export type QaRunStatus = 'open' | 'signed_off';

export interface QaActor {
  id: string;
  login: string;
}

export interface QaFixRequest {
  requestedAt: string;
  requestedBy: QaActor;
  note: string | null;
}

export interface QaPreviousResult {
  runId: string;
  commitSha: string;
  status: QaRunItemStatus;
}

export interface QaRunItem {
  id: string;
  runId: string;
  position: number;
  title: string;
  description: string | null;
  targetPersona: ChecklistTargetPersona;
  verificationType: ChecklistVerificationType;
  testIdentifier: string | null;
  status: QaRunItemStatus;
  notes: string | null;
  defectSeverity: QaDefectSeverity | null;
  reproductionSteps: string | null;
  fixRequest: QaFixRequest | null;
  verifiedBy: QaActor | null;
  verifiedAt: string | null;
  rowVersion: number;
  canUpdate: boolean;
  previous: QaPreviousResult | null;
  automated?: QaAutomatedResultWire | null;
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

export interface QaSignoffInput {
  verdict: QaVerdict;
  summary?: string;
  conditions?: string;
}

export interface QaItemDraft {
  status: QaRunItemStatus;
  notes: string;
  defectSeverity: QaDefectSeverity | '';
  reproductionSteps: string;
}

export interface QaActionError {
  message: string;
  stale: boolean;
}
