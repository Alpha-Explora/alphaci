import type { QaReport, QaReportFormat } from './qa-report.contracts';

function sanitizeFilenamePart(value: string): string {
  const cleaned = value
    .replace(/[^A-Za-z0-9._-]+/g, '-')
    .replace(/-{2,}/g, '-')
    .replace(/^[.-]+/, '')
    .replace(/-$/, '');
  return cleaned || 'unknown';
}

function repoNameFrom(repoFullName: string): string {
  return repoFullName.split('/').pop() || repoFullName;
}

export function buildQaReportFilename(
  report: QaReport,
  format: QaReportFormat,
): string {
  const repo = sanitizeFilenamePart(repoNameFrom(report.project.repoFullName));
  const branch = sanitizeFilenamePart(report.run.branch);
  const sha7 = sanitizeFilenamePart(report.run.commitSha.slice(0, 7));
  return `QA-Report-${repo}-${branch}-${sha7}.${format}`;
}
