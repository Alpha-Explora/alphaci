import type { ProjectAuditPerson } from '@/shared/api/contracts';

import type { AuditRow } from './audit-event-rules';
import { auditActor } from './audit-person-rules';

export const AUDIT_EXPORT_PAGE = 100;
export const AUDIT_EXPORT_MAX = 2000;

const HEADER = [
  'Date and time',
  'User',
  'Role',
  'Action',
  'Description',
  'Details',
  'Reference',
  'Recorded by',
];

function cell(value: string): string {
  const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  return `"${safe.replace(/"/g, '""')}"`;
}

export function auditCsv(
  rows: readonly AuditRow[],
  people: readonly ProjectAuditPerson[],
): string {
  const lines = rows.map((row) => {
    const actor = auditActor(row, people);
    return [
      row.createdAt,
      actor.name,
      actor.role ?? '',
      row.action,
      row.title ?? '',
      row.detail ?? '',
      row.reference ?? '',
      row.scope === 'github' ? 'GitHub' : 'AlphaCI',
    ];
  });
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
