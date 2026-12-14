import type { QaVerdict } from './qa-promotion.js';
import type { QaActor, QaChecklistTargetPersona } from './qa-requirements.js';
import type {
  ProjectQaRun,
  QaDefectSeverity,
  QaRunAutomation,
  QaRunItemFixRequest,
} from './qa-runs.js';

export type QaReportDefectStatus = 'failed' | 'blocked';

export interface QaReportSummary {
  totalItems: number;
  passed: number;
  failed: number;
  blocked: number;
  pending: number;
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

export interface QaProjectReportRepository {
  projectId: string;
  repoFullName: string;
  name: string;
  headSha: string | null;
}

export interface QaProjectReportDefect extends QaReportDefect {
  requirementName: string | null;
  requirementKind: 'functional' | 'system' | null;
}

export interface QaProjectReport {
  schemaVersion: 'qa-report/v2';
  generatedAt: string;
  frozen: boolean;
  project: { id: string; name: string };
  repositories: QaProjectReportRepository[];
  run: ProjectQaRun;
  summary: QaReportSummary;
  defects: QaProjectReportDefect[];
  automatedResults: QaRunAutomation | null;
  signoffHistory: QaReportSignoffHistoryEntry[];
}
