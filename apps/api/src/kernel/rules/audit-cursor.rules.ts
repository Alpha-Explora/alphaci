const TIMESTAMP =
  '\\d{4}-\\d{2}-\\d{2}T\\d{2}:\\d{2}:\\d{2}(?:\\.\\d{1,6})?(?:Z|[+-]\\d{2}:\\d{2})';
const EVENT_ID =
  '[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}';

export const AUDIT_CURSOR_PATTERN = new RegExp(
  `^(${TIMESTAMP})(?:\\|(${EVENT_ID}))?$`,
);

export interface AuditCursor {
  createdAt: string;
  eventId: string | null;
}

export function formatAuditCursor(createdAt: string, eventId: string): string {
  return `${createdAt}|${eventId}`;
}

export function parseAuditCursor(value: string): AuditCursor | null {
  const match = AUDIT_CURSOR_PATTERN.exec(value);
  const createdAt = match?.[1];
  if (!createdAt || Number.isNaN(Date.parse(createdAt))) return null;
  return { createdAt, eventId: match[2] ?? null };
}
