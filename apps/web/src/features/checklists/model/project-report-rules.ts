import type { QaProjectReportWire } from '@/shared/api/contracts';

import type {
  QaProjectReport,
  QaProjectReportRepository,
} from './project-report-types';
import { normalizeProjectRun } from './project-run-rules';
import { sanitizeFilenamePart } from './qa-report-rules';

const RUN_ID_PREFIX_LENGTH = 7;

export function normalizeProjectReport(
  wire: QaProjectReportWire,
): QaProjectReport {
  return {
    schemaVersion: wire.schemaVersion,
    generatedAt: wire.generatedAt,
    frozen: wire.frozen,
    project: wire.project,
    repositories: wire.repositories,
    run: normalizeProjectRun(wire.run),
    summary: wire.summary,
    defects: wire.defects,
    signoffHistory: wire.signoffHistory,
  };
}

export function projectReportBaseName(
  report: Pick<QaProjectReport, 'project' | 'run'>,
): string {
  const project = sanitizeFilenamePart(report.project.name);
  const run = sanitizeFilenamePart(
    report.run.id.slice(0, RUN_ID_PREFIX_LENGTH),
  );
  return `QA-Report-${project}-${run}`;
}

export function projectReportFilename(
  report: Pick<QaProjectReport, 'project' | 'run'>,
  extension: 'json' | 'md' | 'pdf' | 'xlsx',
): string {
  return `${projectReportBaseName(report)}.${extension}`;
}

export function projectReportPageHref(
  deliveryProjectId: string,
  runId: string,
  options: { print?: boolean } = {},
): string {
  const path = `/qa/project-report/${encodeURIComponent(deliveryProjectId)}/${encodeURIComponent(runId)}`;
  return options.print ? `${path}?print=1` : path;
}

export function repositoryHeadLabel(
  repository: Pick<QaProjectReportRepository, 'name' | 'headSha'>,
): string {
  return repository.headSha
    ? `${repository.name} @ ${repository.headSha.slice(0, RUN_ID_PREFIX_LENGTH)}`
    : repository.name;
}
