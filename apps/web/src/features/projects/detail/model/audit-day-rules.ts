export interface AuditDay<T> {
  key: string;
  label: string;
  rows: T[];
}

function dayKey(date: Date): string {
  return [date.getFullYear(), date.getMonth(), date.getDate()].join('-');
}

function dayLabel(date: Date, now: Date, locale?: string): string {
  if (dayKey(date) === dayKey(now)) return 'Today';
  const yesterday = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate() - 1,
  );
  if (dayKey(date) === dayKey(yesterday)) return 'Yesterday';
  return new Intl.DateTimeFormat(locale, {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
    ...(date.getFullYear() === now.getFullYear() ? {} : { year: 'numeric' }),
  }).format(date);
}

export function auditDays<T extends { createdAt: string }>(
  rows: readonly T[],
  now: Date,
  locale?: string,
): AuditDay<T>[] {
  const days: AuditDay<T>[] = [];
  for (const row of rows) {
    const date = new Date(row.createdAt);
    const key = dayKey(date);
    const last = days.at(-1);
    if (last?.key === key) last.rows.push(row);
    else days.push({ key, label: dayLabel(date, now, locale), rows: [row] });
  }
  return days;
}

export function auditClock(iso: string, locale?: string): string {
  const at = Date.parse(iso);
  if (Number.isNaN(at)) return '';
  return new Intl.DateTimeFormat(locale, {
    hour: '2-digit',
    minute: '2-digit',
  }).format(at);
}
