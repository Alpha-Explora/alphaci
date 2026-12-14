import { attachmentCodeMessage } from './qa-error-messages';
import { qaActionError } from './qa-run-rules';
import type { QaRunStatus } from './qa-run-types';
import type {
  QaAttachmentListWire,
  QaAttachmentWire,
} from '@/shared/api/contracts';

import type {
  QaAttachment,
  QaAttachmentRef,
  QaImageType,
  QaRunAttachmentSettings,
} from './qa-attachment-types';
import { record } from './wire-readers';

export const MAX_EVIDENCE_PER_ITEM = 5;

export const MAX_CAPTION_LENGTH = 280;

export const QA_IMAGE_TYPES: ReadonlyArray<QaImageType> = [
  'image/png',
  'image/jpeg',
  'image/webp',
];
const EXPIRY_MARGIN_MS = 15_000;

const LOCAL_HOSTS: ReadonlySet<string> = new Set([
  'localhost',
  '127.0.0.1',
  '[::1]',
]);

export function imageUrl(value: string): string | null {
  try {
    const url = new URL(value);
    if (url.protocol === 'https:') return url.toString();
    return url.protocol === 'http:' && LOCAL_HOSTS.has(url.hostname)
      ? url.toString()
      : null;
  } catch {
    return null;
  }
}

export function normalizeAttachment(wire: QaAttachmentWire): QaAttachment {
  return { ...wire, url: imageUrl(wire.url) };
}

export function normalizeAttachmentList(
  wire: QaAttachmentListWire,
): QaAttachment[] {
  return wire.items.map(normalizeAttachment).sort(byCreatedAt);
}

function byCreatedAt(
  a: Pick<QaAttachment, 'createdAt'>,
  b: Pick<QaAttachment, 'createdAt'>,
): number {
  return a.createdAt.localeCompare(b.createdAt);
}

type RunAttachmentState = {
  status: QaRunStatus;
  attachments: QaRunAttachmentSettings;
};

export function showsEvidence(
  run: Pick<RunAttachmentState, 'attachments'>,
): boolean {
  return run.attachments.enabled;
}

export function canAddEvidence(run: RunAttachmentState): boolean {
  return showsEvidence(run) && run.attachments.canAdd && run.status === 'open';
}

export function canDeleteEvidence(
  attachment: Pick<QaAttachment, 'canDelete'>,
  run: Pick<RunAttachmentState, 'status'>,
): boolean {
  return attachment.canDelete && run.status === 'open';
}

export function evidenceAtLimit(count: number): boolean {
  return count >= MAX_EVIDENCE_PER_ITEM;
}

export function attachmentsByItem(
  list: ReadonlyArray<QaAttachment>,
): Record<string, QaAttachment[]> {
  const byItem: Record<string, QaAttachment[]> = {};
  for (const attachment of [...list].sort(byCreatedAt)) {
    const entries = byItem[attachment.runItemId] ?? [];
    entries.push(attachment);
    byItem[attachment.runItemId] = entries;
  }
  return byItem;
}

export function evidenceCount(
  loaded: ReadonlyArray<QaAttachment> | undefined,
  fromRun: number,
): number {
  return loaded ? loaded.length : fromRun;
}

export function evidenceCountLabel(count: number): string {
  return `${count} ${count === 1 ? 'screenshot' : 'screenshots'}`;
}

export function evidenceAlt(
  attachment: Pick<QaAttachment, 'caption'>,
  index: number,
  itemTitle: string,
): string {
  return (
    attachment.caption ?? `Screenshot ${String(index + 1)} of ${itemTitle}`
  );
}

export function urlExpired(
  attachment: Pick<QaAttachment, 'url' | 'urlExpiresAt'>,
  now: number = Date.now(),
): boolean {
  if (!attachment.url) return true;
  return Date.parse(attachment.urlExpiresAt) - EXPIRY_MARGIN_MS <= now;
}

export function anyUrlExpired(
  list: ReadonlyArray<QaAttachment>,
  now: number = Date.now(),
): boolean {
  return list.some((attachment) => urlExpired(attachment, now));
}

export function captionError(caption: string): string | null {
  return caption.trim().length > MAX_CAPTION_LENGTH
    ? `A caption can be up to ${String(MAX_CAPTION_LENGTH)} characters.`
    : null;
}

export function captionPayload(caption: string): string | null {
  return caption.trim() || null;
}

export function stepIndex(
  index: number,
  delta: number,
  length: number,
): number {
  if (length <= 0) return 0;
  return (((index + delta) % length) + length) % length;
}

export function positionLabel(index: number, length: number): string {
  return `${String(index + 1)} of ${String(length)}`;
}

export function attachmentErrorMessage(
  cause: unknown,
  fallback: string,
): string {
  return attachmentCodeMessage(cause) ?? qaActionError(cause, fallback).message;
}

export const CAPTURE_FAILED =
  'The screen could not be captured. Paste or upload a screenshot instead.';

export function captureErrorMessage(cause: unknown): string | null {
  const name = record(cause)?.name;
  if (name === 'NotAllowedError' || name === 'AbortError') return null;
  return attachmentCodeMessage(cause) ?? CAPTURE_FAILED;
}

export function reportEvidence(
  refs: ReadonlyArray<QaAttachmentRef>,
  loaded: ReadonlyArray<QaAttachment>,
): Array<{ ref: QaAttachmentRef; attachment: QaAttachment | null }> {
  const byId = new Map(loaded.map((attachment) => [attachment.id, attachment]));
  return refs.map((ref) => ({ ref, attachment: byId.get(ref.id) ?? null }));
}

export function reportHasEvidence(
  items: ReadonlyArray<{ attachments: ReadonlyArray<QaAttachmentRef> }>,
): boolean {
  return items.some((item) => item.attachments.length > 0);
}
