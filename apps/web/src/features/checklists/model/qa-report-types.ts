import type { ChecklistTargetPersona } from './checklist-types';
import type {
  QaActor,
  QaDefectSeverity,
  QaFixRequest,
  QaVerdict,
} from './qa-run-types';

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

export type QaReportDefectStatus = 'failed' | 'blocked' | 'returned_to_dev';

export interface QaReportDefect {
  position: number;
  title: string;
  status: QaReportDefectStatus;
  severity: QaDefectSeverity | null;
  notes: string | null;
  reproductionSteps: string | null;
  targetPersona: ChecklistTargetPersona;
  fixRequest: QaFixRequest | null;
}

export interface QaReportSignoffEntry {
  verdict: QaVerdict;
  summary: string | null;
  conditions: string | null;
  signedBy: QaActor;
  signedAt: string;
  supersededAt: string | null;
  supersededBy: QaActor | null;
}
