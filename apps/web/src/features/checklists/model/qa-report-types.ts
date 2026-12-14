import type { ChecklistTargetPersona } from './checklist-types';
import type { QaRunAutomationWire } from './qa-automation-types';
import type {
  QaActor,
  QaDefectSeverity,
  QaFixRequest,
  QaRun,
  QaVerdict,
} from './qa-run-types';

export const QA_REPORT_SCHEMA_VERSION = 'qa-report/v1';

export interface QaReportProject {
  id: string;
  repoFullName: string;
  name: string;
}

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

export interface QaReport {
  schemaVersion: typeof QA_REPORT_SCHEMA_VERSION;
  generatedAt: string;
  frozen: boolean;
  project: QaReportProject;
  run: QaRun;
  summary: QaReportSummary;
  defects: QaReportDefect[];
  automatedResults?: QaRunAutomationWire | null;
  signoffHistory: QaReportSignoffEntry[];
}
