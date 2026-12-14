import type { QaChecklistTargetPersona } from '../qa-checklists/qa-checklists.contracts';
import type {
  QaActor,
  QaDefectSeverity,
  QaRunItemFixRequest,
  QaVerdict,
} from './qa-runs.contracts';

export type QaReportFormat = 'json' | 'md' | 'xlsx';

export type QaReportDefectStatus = 'failed' | 'blocked' | 'returned_to_dev';

export interface QaReportSummary {
  totalItems: number;
  passed: number;
  failed: number;
  blocked: number;
  returnedToDev: number;
  pending: number;
  inProgress: number;
  completionRate: number;
  openDefects: number;
  blockers: number;
  verdict: QaVerdict | null;
}

export interface QaReportDefect {
  position: number;
  title: string;
  status: QaReportDefectStatus;
  severity: QaDefectSeverity | null;
  notes: string | null;
  reproductionSteps: string | null;
  targetPersona: QaChecklistTargetPersona;
  fixRequest: QaRunItemFixRequest | null;
}

export interface QaReportSignoffHistoryEntry {
  verdict: QaVerdict;
  summary: string | null;
  conditions: string | null;
  signedBy: QaActor;
  signedAt: string;
  supersededAt: string;
  supersededBy: { id: string; login: string | null } | null;
}
