import {
  escapeMarkdownHtml,
  markdownTableCell,
} from '#kernel/text/markdown-table-cell';

import type {
  QaReportDefect,
  QaReportFormat,
  QaReportSignoffHistoryEntry,
  QaReportSummary,
} from './qa-report.contracts';
import { buildQaReportDefects, buildQaReportSummary } from './qa-report.mapper';
import type {
  ProjectQaRun,
  ProjectQaRunItem,
  QaRunAutomation,
  QaRunItemStatus,
  QaTestCaseStatus,
} from './qa-runs.contracts';

export const QA_PROJECT_REPORT_SCHEMA_VERSION = 'qa-report/v2' as const;

export const TEST_CASE_STATUS_LABELS: Record<QaTestCaseStatus, string> = {
  pending: 'Pending',
  passed: 'Passed',
  failed: 'Failed',
  blocked: 'Blocked',
  not_applicable: 'Not applicable',
};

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
  automatedResults: QaRunAutomation | null;
  signoffHistory: QaReportSignoffHistoryEntry[];
}

export interface BuildQaProjectReportInput {
  generatedAt: string;
  frozen: boolean;
  run: ProjectQaRun;
  signoffHistory: QaReportSignoffHistoryEntry[];
}

function repoName(repoFullName: string): string {
  return repoFullName.split('/').pop() || repoFullName;
}

export function buildQaProjectReport(
  input: BuildQaProjectReportInput,
): QaProjectReport {
  const { run } = input;
  const itemsByPosition = new Map(
    run.items.map((item) => [item.position, item]),
  );
  return {
    schemaVersion: QA_PROJECT_REPORT_SCHEMA_VERSION,
    generatedAt: input.generatedAt,
    frozen: input.frozen,
    project: { id: run.deliveryProjectId, name: run.deliveryProjectName },
    repositories: run.repositories.map((repository) => ({
      projectId: repository.projectId,
      repoFullName: repository.repoFullName,
      name: repoName(repository.repoFullName),
      headSha: repository.runSha,
    })),
    run,
    summary: buildQaReportSummary(run),
    defects: buildQaReportDefects(run).map((defect) => {
      const item = itemsByPosition.get(defect.position);
      return {
        ...defect,
        requirementName: item?.requirementName ?? null,
        requirementKind: item?.requirementKind ?? null,
      };
    }),
    automatedResults: run.automation ?? null,
    signoffHistory: input.signoffHistory,
  };
}

function sanitizeFilenamePart(value: string): string {
  const cleaned = value
    .replace(/[^A-Za-z0-9._-]+/g, '-')
    .replace(/-{2,}/g, '-')
    .replace(/^[.-]+/, '')
    .replace(/-$/, '');
  return cleaned || 'unknown';
}

export function buildQaProjectReportFilename(
  report: QaProjectReport,
  format: QaReportFormat,
): string {
  const project = sanitizeFilenamePart(report.project.name);
  const run = sanitizeFilenamePart(report.run.id.slice(0, 7));
  return `QA-Report-${project}-${run}.${format}`;
}

const EM_DASH = '—';

const STATUS_LABELS: Record<QaRunItemStatus, string> = {
  pending: 'Pending',
  in_progress: 'In progress',
  passed: 'Passed',
  failed: 'Failed',
  blocked: 'Blocked',
  returned_to_dev: 'Returned to dev',
};

function cell(value: string | null): string {
  if (value === null) {
    return EM_DASH;
  }
  const escaped = markdownTableCell(value);
  return escaped.length > 0 ? escaped : EM_DASH;
}

function inline(value: string): string {
  return escapeMarkdownHtml(value).replace(/\s+/g, ' ').trim();
}

function table(
  headers: readonly string[],
  rows: readonly (readonly string[])[],
): string {
  return [
    `| ${headers.join(' | ')} |`,
    `| ${headers.map(() => '---').join(' | ')} |`,
    ...rows.map((row) => `| ${row.join(' | ')} |`),
  ].join('\n');
}

function utc(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return iso;
  }
  const [datePart, timePart] = date.toISOString().split('T');
  return `${datePart} ${(timePart ?? '').replace(/\.\d+Z$/, '').replace(/Z$/, '')} UTC`;
}

function itemsByRequirement(
  items: readonly ProjectQaRunItem[],
): Array<{ name: string; kind: string; items: ProjectQaRunItem[] }> {
  const groups: Array<{
    key: string;
    name: string;
    kind: string;
    items: ProjectQaRunItem[];
  }> = [];
  for (const item of items) {
    const key = item.requirementId ?? `deleted:${item.requirementName ?? ''}`;
    let group = groups.find((candidate) => candidate.key === key);
    if (!group) {
      group = {
        key,
        name: item.requirementName ?? 'Removed requirement',
        kind:
          item.requirementKind === 'functional'
            ? 'Feature'
            : item.requirementKind === 'system'
              ? 'System requirement'
              : 'Requirement',
        items: [],
      };
      groups.push(group);
    }
    group.items.push(item);
  }
  return groups;
}

function screenshotLines(items: readonly ProjectQaRunItem[]): string[] {
  const lines = items.flatMap((item) =>
    (item.attachments ?? []).map(
      (attachment) =>
        `- #${item.position + 1} ${inline(item.title)} - Screenshot: ${
          attachment.caption ? inline(attachment.caption) : '(no caption)'
        }`,
    ),
  );
  return lines.length > 0 ? ['', ...lines] : [];
}

function testCaseLines(items: readonly ProjectQaRunItem[]): string[] {
  return items.flatMap((item) => {
    const rows = (item.testCategories ?? []).flatMap((category) =>
      category.testCases.map((testCase) => [
        cell(category.name),
        cell(testCase.title),
        cell(testCase.expectedResult),
        TEST_CASE_STATUS_LABELS[testCase.status],
        cell(testCase.verifiedBy?.login ?? null),
        cell(testCase.notes),
      ]),
    );
    if (rows.length === 0) return [];
    return [
      '',
      `#### #${item.position + 1} ${inline(item.title)} - test cases`,
      '',
      table(
        [
          'Category',
          'Test case',
          'Expected result',
          'Result',
          'Verified by',
          'Notes',
        ],
        rows,
      ),
    ];
  });
}

export function renderQaProjectReportMarkdown(report: QaProjectReport): string {
  const { run, summary } = report;
  const sections: string[] = [];

  sections.push(
    [
      `# QA Report - ${inline(report.project.name)}`,
      '',
      `- **Run:** ${run.id} (${run.status === 'open' ? 'open' : 'signed off'})`,
      `- **Branch:** ${inline(run.branch)}`,
      `- **Started:** ${utc(run.createdAt)} by ${run.createdBy.login}`,
      `- **Generated:** ${utc(report.generatedAt)}${report.frozen ? ' (frozen at sign-off)' : ''}`,
    ].join('\n'),
  );

  sections.push(
    [
      '## Repositories',
      '',
      table(
        ['Repository', 'uat head at run start'],
        report.repositories.map((repository) => [
          cell(repository.repoFullName),
          repository.headSha
            ? `\`${repository.headSha.slice(0, 7)}\``
            : EM_DASH,
        ]),
      ),
    ].join('\n'),
  );

  sections.push(
    [
      '## Executive summary',
      '',
      `- **Verdict:** ${summary.verdict ?? 'Not signed off'}`,
      `- **Items:** ${summary.totalItems} (${summary.passed} passed, ${summary.failed} failed, ${summary.blocked} blocked, ${summary.returnedToDev} returned to dev, ${summary.pending} pending)`,
      `- **Completion:** ${(summary.completionRate * 100).toFixed(1)}%`,
      `- **Open defects:** ${summary.openDefects} (${summary.blockers} blocker${summary.blockers === 1 ? '' : 's'})`,
    ].join('\n'),
  );

  const checklist = itemsByRequirement(run.items).map((group) =>
    [
      `### ${inline(group.name)} (${group.kind})`,
      '',
      table(
        ['#', 'Item', 'Acceptance criteria', 'Status', 'Verified by', 'Notes'],
        group.items.map((item) => [
          String(item.position + 1),
          cell(item.title),
          cell(item.acceptanceCriteria),
          STATUS_LABELS[item.status],
          cell(item.verifiedBy?.login ?? null),
          cell(item.notes),
        ]),
      ),
      ...screenshotLines(group.items),
      ...testCaseLines(group.items),
    ].join('\n'),
  );
  sections.push(['## Checklist', '', ...checklist].join('\n'));

  if (report.defects.length > 0) {
    sections.push(
      [
        '## Defects',
        '',
        table(
          ['Severity', 'Item', 'Requirement', 'Status', 'Notes'],
          report.defects.map((defect) => [
            defect.severity ?? 'Unrated',
            cell(defect.title),
            cell(defect.requirementName),
            STATUS_LABELS[defect.status],
            cell(defect.notes),
          ]),
        ),
      ].join('\n'),
    );
  }

  if (run.signoff) {
    const signoff = run.signoff;
    sections.push(
      [
        '## Sign-off',
        '',
        `- **Verdict:** ${signoff.verdict}`,
        `- **Signed by:** ${signoff.signedBy.login} at ${utc(signoff.signedAt)}`,
        ...(signoff.summary
          ? [`- **Summary:** ${inline(signoff.summary)}`]
          : []),
        ...(signoff.conditions
          ? [`- **Conditions:** ${inline(signoff.conditions)}`]
          : []),
      ].join('\n'),
    );
  }

  if (report.signoffHistory.length > 0) {
    sections.push(
      [
        '## Sign-off history',
        '',
        table(
          ['Verdict', 'Signed by', 'Signed at', 'Superseded at'],
          report.signoffHistory.map((entry) => [
            entry.verdict,
            cell(entry.signedBy.login),
            utc(entry.signedAt),
            utc(entry.supersededAt),
          ]),
        ),
      ].join('\n'),
    );
  }

  return `${sections.join('\n\n')}\n`;
}
