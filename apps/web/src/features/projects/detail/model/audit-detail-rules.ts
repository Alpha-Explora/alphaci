import type { ProjectAuditEvent } from '@/shared/api/contracts';

type Metadata = Readonly<Record<string, unknown>>;

const PROGRESS: Readonly<Record<string, string>> = {
  todo: 'To do',
  in_progress: 'In progress',
  done: 'In QA',
};

const VERDICTS: Readonly<Record<string, string>> = {
  pending: 'Not tested',
  passed: 'Passed',
  failed: 'Failed',
  blocked: 'Blocked',
};

function text(value: unknown): string | null {
  return typeof value === 'string' && value.trim() ? value.trim() : null;
}

function inWords(value: string): string {
  const words = value.replace(/[_-]+/g, ' ').trim();
  return words.charAt(0).toUpperCase() + words.slice(1);
}

function pair(
  from: unknown,
  to: unknown,
  labels: Readonly<Record<string, string>> = {},
): string | null {
  const [before, after] = [text(from), text(to)];
  if (!before || !after) return null;
  return `${labels[before] ?? before} to ${labels[after] ?? after}`;
}

function assignment(meta: Metadata): string | null {
  if (meta.toAssignee === undefined) return null;
  const login = text(meta.toAssignee);
  return login ? `to ${login}` : 'to nobody';
}

function schedule(meta: Metadata): string | null {
  const parts: string[] = [];
  if (meta.dueDate !== undefined)
    parts.push(meta.dueDate ? `due ${text(meta.dueDate)}` : 'no due date');
  if (meta.priority !== undefined)
    parts.push(
      meta.priority ? `${text(meta.priority)} priority` : 'no priority',
    );
  return parts.length > 0 ? parts.join(', ') : null;
}

function changeOf(meta: Metadata): string | null {
  return (
    pair(meta.from, meta.to, PROGRESS) ??
    pair(meta.fromStatus, meta.toStatus, VERDICTS) ??
    pair(meta.fromColumn, meta.toColumn) ??
    assignment(meta) ??
    schedule(meta)
  );
}

function reasonOf(meta: Metadata): string | null {
  const reason = text(meta.reason);
  return reason && /\s/.test(reason) ? `Reason: ${reason}` : null;
}

function verdictOf(meta: Metadata): string | null {
  const verdict = text(meta.verdict);
  return verdict ? inWords(verdict) : null;
}

const CODE_LIKE_MESSAGE = /^QA (?:run|requirement|test cases) /;

function messageOf(message: string, label: string): string | null {
  const said = message.trim();
  if (CODE_LIKE_MESSAGE.test(said))
    return said.startsWith('QA run')
      ? null
      : (/"(.+)"/.exec(said)?.[1] ?? null);
  return said.toLowerCase() === label.toLowerCase() ? null : said || null;
}

export function auditDetail(
  event: Pick<ProjectAuditEvent, 'message' | 'metadata' | 'subject'>,
  label: string,
): string | null {
  const { metadata } = event;
  const subject = event.subject ?? text(metadata.itemTitle);
  const parts = [
    subject ?? messageOf(event.message, label),
    changeOf(metadata),
    verdictOf(metadata),
    reasonOf(metadata),
  ].filter((part) => part !== null);
  return parts.length > 0 ? parts.join(' · ') : null;
}

const STORY_CHANGES: Readonly<Record<string, string>> = {
  added: 'Story added',
  edited: 'Story edited',
  scheduled: 'Story rescheduled',
  deleted: 'Story deleted',
};

export function storyChangeLabel(
  eventCode: string,
  meta: Metadata,
): string | null {
  if (eventCode !== 'qa.requirement.updated') return null;
  return STORY_CHANGES[text(meta.change) ?? ''] ?? null;
}

const TROUBLE_CODES: ReadonlySet<string> = new Set([
  'qa.promotion.override_merged',
  'qa.item.po_rejected',
  'drift_detected',
  'quota_blocked',
]);

export function isTrouble(eventCode: string, meta: Metadata): boolean {
  return (
    TROUBLE_CODES.has(eventCode) ||
    /_(?:failed|rejected)$/.test(eventCode) ||
    meta.forced === true ||
    meta.toStatus === 'failed'
  );
}
