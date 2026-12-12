import type {
  ChecklistTargetPersona,
  ChecklistVerificationType,
  QaChecklist,
  QaChecklistItem,
} from './checklist-types';
import { isStaleCode, qaCodeMessage } from './qa-error-messages';

export const TARGET_PERSONA_OPTIONS: ReadonlyArray<{
  value: ChecklistTargetPersona;
  label: string;
}> = [
  { value: 'all', label: 'Everyone' },
  { value: 'developer', label: 'Developer' },
  { value: 'qa', label: 'QA Team' },
];

export const VERIFICATION_TYPE_OPTIONS: ReadonlyArray<{
  value: ChecklistVerificationType;
  label: string;
}> = [
  { value: 'manual', label: 'Manual check' },
  { value: 'playwright', label: 'Playwright E2E' },
  { value: 'unit_test', label: 'Unit test' },
  { value: 'bruno', label: 'Bruno API' },
];

const PERSONA_LABELS: Record<ChecklistTargetPersona, string> = {
  developer: 'Developer',
  qa: 'QA Team',
  all: 'Everyone',
};

const VERIFICATION_LABELS: Record<ChecklistVerificationType, string> = {
  manual: 'Manual check',
  playwright: 'Playwright E2E',
  unit_test: 'Unit test',
  bruno: 'Bruno API',
};

const TEST_IDENTIFIER_PLACEHOLDERS: Record<ChecklistVerificationType, string> =
  {
    manual: '',
    playwright: 'e2e/checkout.spec.ts › pays with a saved card',
    unit_test: 'src/cart/cart-total.test.ts',
    bruno: 'collections/orders/create-order.bru',
  };

export const QA_CHECKLISTS_SECTION = 'qa-checklists';

export function targetPersonaLabel(persona: ChecklistTargetPersona): string {
  return PERSONA_LABELS[persona] ?? persona;
}

export function verificationTypeLabel(type: ChecklistVerificationType): string {
  return VERIFICATION_LABELS[type] ?? type;
}

export function needsTestIdentifier(type: ChecklistVerificationType): boolean {
  return type !== 'manual';
}

export function testIdentifierPlaceholder(
  type: ChecklistVerificationType,
): string {
  return TEST_IDENTIFIER_PLACEHOLDERS[type] ?? '';
}

export function itemCountLabel(count: number): string {
  return `${count} ${count === 1 ? 'item' : 'items'}`;
}

export function automatedItemCount(
  items: ReadonlyArray<QaChecklistItem>,
): number {
  return items.filter((item) => needsTestIdentifier(item.verificationType))
    .length;
}

export function isArchived(
  checklist: Pick<QaChecklist, 'archivedAt'>,
): boolean {
  return checklist.archivedAt !== null;
}

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

function plural(value: number, unit: string): string {
  return `${value} ${unit}${value === 1 ? '' : 's'} ago`;
}

export function updatedLabel(iso: string, now: number): string {
  const at = Date.parse(iso);
  if (Number.isNaN(at)) return 'Updated recently';
  const elapsed = Math.max(0, now - at);
  if (elapsed < MINUTE) return 'Updated just now';
  if (elapsed < HOUR)
    return `Updated ${plural(Math.floor(elapsed / MINUTE), 'minute')}`;
  if (elapsed < DAY)
    return `Updated ${plural(Math.floor(elapsed / HOUR), 'hour')}`;
  if (elapsed < 30 * DAY)
    return `Updated ${plural(Math.floor(elapsed / DAY), 'day')}`;
  return `Updated ${new Date(at).toISOString().slice(0, 10)}`;
}

export function sortChecklists(
  items: ReadonlyArray<QaChecklist>,
): QaChecklist[] {
  return [...items].sort((a, b) => {
    const archivedOrder = Number(isArchived(a)) - Number(isArchived(b));
    if (archivedOrder !== 0) return archivedOrder;
    return b.updatedAt.localeCompare(a.updatedAt);
  });
}

export function checklistManageHref(
  workspaceId: string,
  checklistId?: string,
): string {
  const params = new URLSearchParams({ workspace: workspaceId });
  if (checklistId) params.set('checklist', checklistId);
  return `/checklists?${params.toString()}`;
}

export function checklistOwningProjectId(
  checklist: Pick<QaChecklist, 'deliveryProjectId'>,
): string | null {
  const id = checklist.deliveryProjectId;
  return typeof id === 'string' && id.trim() ? id : null;
}

export function projectRequirementsHref(
  workspaceId: string,
  deliveryProjectId?: string | null,
): string {
  const params = new URLSearchParams({ group: workspaceId });
  if (deliveryProjectId) params.set('project', deliveryProjectId);
  return `/workflows?${params.toString()}`;
}

export const STALE_CHECKLIST_MESSAGE =
  'Someone else changed this checklist since you opened it. Reload to see their version, then make your change again.';

function errorStatus(cause: unknown): number | null {
  if (typeof cause !== 'object' || cause === null) return null;
  const status = (cause as { status?: unknown }).status;
  return typeof status === 'number' ? status : null;
}

function errorDetail(cause: unknown): string {
  const details = (cause as { details?: { message?: unknown } } | null)
    ?.details;
  const message = details?.message;
  if (Array.isArray(message)) return message.join(' ').toLowerCase();
  return typeof message === 'string' ? message.toLowerCase() : '';
}

function conflictMessage(detail: string): string {
  if (detail.includes('archived')) {
    return 'This checklist is archived, so it can no longer be changed.';
  }
  if (
    detail.includes('name') ||
    detail.includes('exists') ||
    detail.includes('duplicate')
  ) {
    return 'This team already has a checklist with that name. Pick another name.';
  }
  return STALE_CHECKLIST_MESSAGE;
}

export function isStaleConflict(cause: unknown): boolean {
  if (qaCodeMessage(cause)) return isStaleCode(cause);
  return (
    errorStatus(cause) === 409 &&
    conflictMessage(errorDetail(cause)) === STALE_CHECKLIST_MESSAGE
  );
}

export function checklistErrorMessage(
  cause: unknown,
  fallback: string,
): string {
  const coded = qaCodeMessage(cause);
  if (coded) return coded;
  const status = errorStatus(cause);
  if (status === 409) return conflictMessage(errorDetail(cause));
  if (status === 403)
    return 'Only Product owners and admins can change QA checklists.';
  if (status === 404) {
    return 'This checklist no longer exists, or you are no longer in this team.';
  }
  return fallback;
}
