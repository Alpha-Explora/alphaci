import type { QaChecklistTargetPersona } from '../qa-checklists/qa-checklists.contracts';
import type {
  QaActor,
  QaDefectSeverity,
  QaRun,
  QaRunAutomation,
  QaRunItemFixRequest,
  QaVerdict,
} from './qa-runs.contracts';

export const QA_REPORT_SCHEMA_VERSION = 'qa-report/v1' as const;

export const QA_REPORT_FORMATS = ['json', 'md', 'xlsx'] as const;
export type QaReportFormat = (typeof QA_REPORT_FORMATS)[number];

export type QaReportDefectStatus = 'failed' | 'blocked' | 'returned_to_dev';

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

export interface QaReport {
  schemaVersion: typeof QA_REPORT_SCHEMA_VERSION;
  generatedAt: string;
  frozen: boolean;
  project: QaReportProject;
  run: QaRun;
  summary: QaReportSummary;
  defects: QaReportDefect[];
  automatedResults: QaRunAutomation | null;
  signoffHistory: QaReportSignoffHistoryEntry[];
}
