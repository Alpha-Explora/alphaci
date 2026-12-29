import {
  blankStoryRow,
  isBlankStory,
  isUntitledStory,
} from './new-story-rules';
import { qaCodeMessage, isStaleCode } from './qa-error-messages';
import {
  createRequirementPayload,
  kindCopy,
  REQUIREMENT_ITEM_TITLE_MAX,
  REQUIREMENT_NAME_MAX,
  requirementDraftError,
  requirementError,
  type RequirementError,
} from './requirement-rules';
import type {
  CreateRequirementBatchInput,
  RequirementCardDraft,
  RequirementDraft,
  RequirementKind,
} from './requirement-types';
import { errorCode, errorDetails } from './wire-readers';

export const REQUIREMENT_BATCH_MAX = 20;

const KEY_PREFIX = 'card-';

export function blankCard(key: string): RequirementCardDraft {
  return { key, name: '', description: '', stories: [blankStoryRow()] };
}

export function firstCards(): RequirementCardDraft[] {
  return [blankCard(`${KEY_PREFIX}1`)];
}

export function nextCardKey(
  cards: ReadonlyArray<Pick<RequirementCardDraft, 'key'>>,
): string {
  let highest = 0;
  for (const card of cards) {
    const number = Number.parseInt(card.key.slice(KEY_PREFIX.length), 10);
    if (card.key.startsWith(KEY_PREFIX) && Number.isFinite(number))
      highest = Math.max(highest, number);
  }
  return `${KEY_PREFIX}${highest + 1}`;
}

export function canAddCard(cards: ReadonlyArray<unknown>): boolean {
  return cards.length < REQUIREMENT_BATCH_MAX;
}

export function addCard(
  cards: ReadonlyArray<RequirementCardDraft>,
  key: string,
): RequirementCardDraft[] {
  return canAddCard(cards) ? [...cards, blankCard(key)] : [...cards];
}

export function removeCard(
  cards: ReadonlyArray<RequirementCardDraft>,
  key: string,
): RequirementCardDraft[] {
  const rest = cards.filter((card) => card.key !== key);
  return rest.length > 0 ? rest : [...cards];
}

export function updateCard(
  cards: ReadonlyArray<RequirementCardDraft>,
  key: string,
  change: (card: RequirementCardDraft) => RequirementCardDraft,
): RequirementCardDraft[] {
  return cards.map((card) => (card.key === key ? change(card) : card));
}

export function isBlankCard(card: RequirementDraft): boolean {
  return (
    !card.name.trim() &&
    !card.description.trim() &&
    card.stories.every(isBlankStory)
  );
}

export function cardsToSend(
  cards: ReadonlyArray<RequirementCardDraft>,
): RequirementCardDraft[] {
  const filled = cards.filter((card) => !isBlankCard(card));
  return filled.length > 0 ? filled : cards.slice(0, 1);
}

function nameKey(card: RequirementDraft): string {
  return card.name.trim().toLowerCase();
}

export function cardErrors(
  cards: ReadonlyArray<RequirementCardDraft>,
  kind: RequirementKind,
): Record<string, string> {
  const errors: Record<string, string> = {};
  const seen = new Set<string>();
  const singular = kindCopy(kind).singular;
  for (const card of cardsToSend(cards)) {
    const own = requirementDraftError(card, kind);
    const name = nameKey(card);
    if (own) errors[card.key] = own;
    else if (seen.has(name))
      errors[card.key] =
        `Another ${singular} in this dialog already has this name.`;
    seen.add(name);
  }
  return errors;
}

export function batchPayload(
  kind: RequirementKind,
  cards: ReadonlyArray<RequirementCardDraft>,
): CreateRequirementBatchInput {
  return {
    kind,
    requirements: cardsToSend(cards).map((card) => {
      const { kind: _kind, ...body } = createRequirementPayload(kind, card);
      return body;
    }),
  };
}

export function sentCardKeys(
  cards: ReadonlyArray<RequirementCardDraft>,
): string[] {
  return cardsToSend(cards).map((card) => card.key);
}

export function batchSubmitLabel(
  kind: RequirementKind,
  cards: ReadonlyArray<RequirementCardDraft>,
): string {
  const copy = kindCopy(kind);
  const count = cardsToSend(cards).length;
  return count <= 1
    ? `Create ${copy.singular.toLowerCase()}`
    : `Create ${count} ${copy.plural.toLowerCase()}`;
}

export function addCardLabel(kind: RequirementKind): string {
  return kind === 'system' ? 'Add requirement' : 'Add feature';
}

export function cardHeading(kind: RequirementKind, position: number): string {
  return `${kindCopy(kind).singular} ${position}`;
}

export function batchLimitNote(kind: RequirementKind): string {
  return `Up to ${REQUIREMENT_BATCH_MAX} ${kindCopy(kind).plural.toLowerCase()} at a time.`;
}

export function untitledLabel(kind: RequirementKind): string {
  return kind === 'system' ? 'Untitled requirement' : 'Untitled feature';
}

export interface CardTabLabel {
  text: string;
  untitled: boolean;
}

export function cardTabLabel(
  kind: RequirementKind,
  card: Pick<RequirementDraft, 'name'>,
): CardTabLabel {
  const name = card.name.trim().replace(/\s+/g, ' ');
  return name
    ? { text: name, untitled: false }
    : { text: untitledLabel(kind), untitled: true };
}

export function cardStoryCount(
  card: Pick<RequirementDraft, 'stories'>,
): number {
  return card.stories.filter((row) => row.title.trim()).length;
}

export function storyCountLabel(kind: RequirementKind, count: number): string {
  const [one, many] =
    kind === 'system' ? ['item', 'items'] : ['story', 'stories'];
  if (count === 0) return `No ${many}`;
  return `${count} ${count === 1 ? one : many}`;
}

export function cardPosition(
  kind: RequirementKind,
  index: number,
  total: number,
): string {
  return `${kindCopy(kind).singular} ${index + 1} of ${total}`;
}

export function resolveSelectedKey(
  cards: ReadonlyArray<Pick<RequirementCardDraft, 'key'>>,
  selectedKey: string | null,
): string {
  const kept = cards.find((card) => card.key === selectedKey);
  return (kept ?? cards[0])?.key ?? '';
}

export function selectedAfterRemove(
  cards: ReadonlyArray<Pick<RequirementCardDraft, 'key'>>,
  selectedKey: string | null,
  removedKey: string,
): string {
  const current = resolveSelectedKey(cards, selectedKey);
  if (current !== removedKey || cards.length <= 1) return current;
  const at = cards.findIndex((card) => card.key === removedKey);
  return (cards[at + 1] ?? cards[at - 1]).key;
}

const TAB_STEPS: Readonly<Record<string, number>> = {
  ArrowDown: 1,
  ArrowRight: 1,
  ArrowUp: -1,
  ArrowLeft: -1,
};

export function tabIndexForKey(
  key: string,
  index: number,
  total: number,
): number | null {
  if (total <= 0) return null;
  if (key === 'Home') return 0;
  if (key === 'End') return total - 1;
  const step = TAB_STEPS[key];
  return step === undefined ? null : (index + step + total) % total;
}

export function firstInvalidCardKey(
  cards: ReadonlyArray<Pick<RequirementCardDraft, 'key'>>,
  errors: Readonly<Record<string, string>>,
): string | null {
  return cards.find((card) => errors[card.key] !== undefined)?.key ?? null;
}

export type CardErrorField =
  { field: 'name' } | { field: 'story'; row: number };

export function cardErrorField(
  card: Pick<RequirementDraft, 'name' | 'stories'>,
): CardErrorField {
  const name = card.name.trim();
  if (!name || name.length > REQUIREMENT_NAME_MAX) return { field: 'name' };
  const row = card.stories.findIndex(
    (story) =>
      isUntitledStory(story) ||
      story.title.trim().length > REQUIREMENT_ITEM_TITLE_MAX,
  );
  return row >= 0 ? { field: 'story', row } : { field: 'name' };
}

export function cardReference(
  kind: RequirementKind,
  cards: ReadonlyArray<RequirementCardDraft>,
  key: string,
): string {
  const at = cards.findIndex((card) => card.key === key);
  const label = at >= 0 ? cardTabLabel(kind, cards[at]) : null;
  return label && !label.untitled
    ? `"${label.text}"`
    : cardHeading(kind, at + 1);
}

const CARD_CODES: ReadonlySet<string> = new Set([
  'REQUIREMENT_BATCH_DUPLICATE_NAME',
  'REQUIREMENT_NAME_TAKEN',
]);

export interface RequirementBatchError extends RequirementError {
  cardKey: string | null;
  cardMessage: string | null;
}

function indexedKey(
  cause: unknown,
  sentKeys: ReadonlyArray<string>,
): string | null {
  if (!CARD_CODES.has(errorCode(cause))) return null;
  const index = errorDetails(cause)?.index;
  return typeof index === 'number' && Number.isInteger(index)
    ? (sentKeys[index] ?? null)
    : null;
}

export function requirementBatchError(
  cause: unknown,
  kind: RequirementKind,
  cards: ReadonlyArray<RequirementCardDraft>,
  fallback: string,
): RequirementBatchError {
  const cardKey = indexedKey(cause, sentCardKeys(cards));
  if (!cardKey)
    return {
      ...requirementError(cause, fallback),
      cardKey: null,
      cardMessage: null,
    };
  return {
    message: `Nothing was created. Fix ${cardReference(kind, cards, cardKey)}, then try again.`,
    stale: isStaleCode(cause),
    cardKey,
    cardMessage: qaCodeMessage(cause) ?? fallback,
  };
}
