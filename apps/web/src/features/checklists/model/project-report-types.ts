import type { ProjectQaRun } from './project-run-types';
import type {
  QaReportDefect,
  QaReportSignoffEntry,
  QaReportSummary,
} from './qa-report-types';

export const QA_PROJECT_REPORT_SCHEMA_VERSION = 'qa-report/v2';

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
  schemaVersion: typeof QA_PROJECT_REPORT_SCHEMA_VERSION;
  generatedAt: string;
  frozen: boolean;
  project: { id: string; name: string };
  repositories: QaProjectReportRepository[];
  run: ProjectQaRun;
  summary: QaReportSummary;
  defects: QaProjectReportDefect[];
  signoffHistory: QaReportSignoffEntry[];
}
