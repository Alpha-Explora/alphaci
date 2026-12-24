import type { AuditRow } from './audit-event-rules';

export const AUDIT_EXPORT_PAGE = 100;
export const AUDIT_EXPORT_MAX = 2000;

const HEADER = ['When', 'Who', 'What', 'Details', 'Repository', 'Recorded by'];

function cell(value: string): string {
  const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  return `"${safe.replace(/"/g, '""')}"`;
}

export function auditCsv(rows: readonly AuditRow[]): string {
  const lines = rows.map((row) => [
    row.createdAt,
    row.actor,
    row.label,
    row.detail ?? '',
    row.repository ?? '',
    row.scope === 'github' ? 'GitHub' : 'AlphaCI',
  ]);
  return `\uFEFF${[HEADER, ...lines]
    .map((line) => line.map(cell).join(','))
    .join('\r\n')}\r\n`;
}

export function auditFileName(projectName: string, now: Date): string {
  const name = projectName
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
  return `${name || 'project'}-audit-${now.toISOString().slice(0, 10)}.csv`;
}
