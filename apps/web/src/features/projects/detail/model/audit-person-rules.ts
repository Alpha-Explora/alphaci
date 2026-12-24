import {
  APP_ROLE_BADGE_LABELS,
  type AppRole,
  type ProjectAuditPerson,
} from '@/shared/api/contracts';

import type { AuditRow } from './audit-event-rules';

export interface AuditActor {
  name: string;
  role: string | null;
  avatarUrl: string | null;
}

function roleLabel(role: string | null | undefined): string | null {
  return role && role in APP_ROLE_BADGE_LABELS
    ? APP_ROLE_BADGE_LABELS[role as AppRole]
    : null;
}

export function auditActor(
  row: Pick<AuditRow, 'actorId' | 'actorLogin' | 'actorRole' | 'scope'>,
  people: readonly ProjectAuditPerson[],
): AuditActor {
  const person = people.find(({ id }) => id === row.actorId);
  const name = row.actorLogin ?? person?.login;
  if (!name) return { name: 'AlphaCI', role: 'System', avatarUrl: null };
  return {
    name,
    role:
      roleLabel(row.actorRole ?? person?.role) ??
      (row.scope === 'github' ? 'GitHub' : null),
    avatarUrl: person?.avatarUrl ?? null,
  };
}

export function auditDate(iso: string, locale?: string): string {
  const at = Date.parse(iso);
  if (Number.isNaN(at)) return '';
  return new Intl.DateTimeFormat(locale, { dateStyle: 'medium' }).format(at);
}

export function auditClock(iso: string, locale?: string): string {
  const at = Date.parse(iso);
  if (Number.isNaN(at)) return '';
  return new Intl.DateTimeFormat(locale, {
    hour: '2-digit',
    minute: '2-digit',
  }).format(at);
}
