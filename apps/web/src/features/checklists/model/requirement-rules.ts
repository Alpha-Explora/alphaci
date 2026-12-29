import { canManageRequirements } from '@alphaci/persona-rules';
import type {
  AppRole,
  ProjectRequirementsResponseWire,
  RequirementItemWire,
  RequirementsOverviewWire,
  RequirementWire,
  UpdateStoryRequest,
} from '@/shared/api/contracts';

import { scheduleFrom } from './backlog-schedule-rules';
import { needsTestIdentifier } from './checklist-rules';
import {
  blankStoryRow,
  isBlankStory,
  isUntitledStory,
  newStoryPayload,
} from './new-story-rules';
import { isStaleCode, qaCodeMessage } from './qa-error-messages';
import type {
  CreateRequirementInput,
  ProgressCounts,
  ProjectRequirements,
  Requirement,
  RequirementDraft,
  RequirementItem,
  RequirementItemDraft,
  RequirementItemInput,
  RequirementKind,
  RequirementProgress,
  StoryRowDraft,
  UpdateRequirementInput,
} from './requirement-types';
import { normalizeTestCategories } from './test-case-rules';
import { errorStatus } from './wire-readers';

type Role = AppRole | null | undefined;

export const REQUIREMENT_KINDS: ReadonlyArray<RequirementKind> = [
  'functional',
  'system',
];

export const PROGRESS_VALUES: ReadonlyArray<RequirementProgress> = [
  'todo',
  'in_progress',
  'done',
];
export const REQUIREMENT_NAME_MAX = 200;
export const REQUIREMENT_ITEM_TITLE_MAX = 300;
export const ACCEPTANCE_CRITERIA_MAX = 4000;
export const TEST_IDENTIFIER_MAX = 500;

const PROGRESS_SETTERS: ReadonlyArray<AppRole> = ['member', 'lead', 'admin'];
const VERIFIERS: ReadonlyArray<AppRole> = ['qa', 'lead', 'admin'];
const RUN_REOPENERS: ReadonlyArray<AppRole> = ['lead', 'admin'];

function named(list: ReadonlyArray<AppRole>, role: Role): boolean {
  return role !== null && role !== undefined && list.includes(role);
}

export { canManageRequirements };

export function canSetProgress(role: Role): boolean {
  return named(PROGRESS_SETTERS, role);
}

export function canSetVerification(role: Role): boolean {
  return named(VERIFIERS, role);
}

export function canReopenProjectRun(role: Role): boolean {
  return named(RUN_REOPENERS, role);
}

export function resolveFlag(serverFlag: unknown, fallback: boolean): boolean {
  return typeof serverFlag === 'boolean' ? serverFlag : fallback;
}

export interface RequirementPermissions {
  canManage: boolean;
  canSetProgress: boolean;
}

export function resolveRequirementPermissions(
  data: Pick<ProjectRequirements, 'permissions'> | null,
  role: Role,
): RequirementPermissions {
  if (data) return data.permissions;
  return {
    canManage: canManageRequirements(role),
    canSetProgress: canSetProgress(role),
  };
}

export function isRequirementArchived(
  requirement: Pick<Requirement, 'archivedAt'>,
): boolean {
  return requirement.archivedAt !== null;
}

export function itemProgressEditable(
  item: Pick<RequirementItem, 'canSetProgress'>,
  canSetProgressHere: boolean,
  archived = false,
): boolean {
  return !archived && canSetProgressHere && item.canSetProgress;
}

const PROGRESS_LABELS: Record<RequirementProgress, string> = {
  todo: 'To do',
  in_progress: 'In progress',
  done: 'Done',
};

export function progressLabel(progress: RequirementProgress): string {
  return PROGRESS_LABELS[progress] ?? progress;
}

export type ProgressTone = 'neutral' | 'info' | 'success';

const PROGRESS_TONES: Record<RequirementProgress, ProgressTone> = {
  todo: 'neutral',
  in_progress: 'info',
  done: 'success',
};

export function progressTone(progress: RequirementProgress): ProgressTone {
  return PROGRESS_TONES[progress] ?? 'neutral';
}

export interface KindCopy {
  section: string;
  lede: string;
  singular: string;
  plural: string;
  item: string;
  items: string;
  create: string;
  addItem: string;
  empty: string;
}

const KIND_COPY: Record<RequirementKind, KindCopy> = {
  functional: {
    section: 'Functional Requirements (Features)',
    lede: 'What the product must do. Each Feature is told as User stories, with the acceptance criteria QA verifies.',
    singular: 'Feature',
    plural: 'Features',
    item: 'User story',
    items: 'User stories',
    create: 'New Feature',
    addItem: 'Add user story',
    empty: 'No Features yet.',
  },
  system: {
    section: 'System requirements',
    lede: 'Checks every repository in this Project must pass: security, performance, release hygiene. Earlier team checklists live here.',
    singular: 'System requirement',
    plural: 'System requirements',
    item: 'Item',
    items: 'Items',
    create: 'New system requirement',
    addItem: 'Add item',
    empty: 'No System requirements yet.',
  },
};

export function kindCopy(kind: RequirementKind): KindCopy {
  return KIND_COPY[kind];
}

export function progressSummaryLabel(counts: ProgressCounts): string {
  const total = counts.todo + counts.in_progress + counts.done;
  if (total === 0) return 'No items yet';
  return `${counts.done} of ${total} done`;
}

export function donePercent(counts: ProgressCounts): number {
  const total = counts.todo + counts.in_progress + counts.done;
  return total === 0 ? 0 : Math.round((counts.done / total) * 100);
}

export function countProgress(
  items: ReadonlyArray<Pick<RequirementItem, 'progress'>>,
): ProgressCounts {
  const counts: ProgressCounts = { todo: 0, in_progress: 0, done: 0 };
  for (const item of items) counts[item.progress] += 1;
  return counts;
}

export function normalizeRequirementItem(
  wire: RequirementItemWire,
  requirementId: string,
): RequirementItem {
  return {
    id: wire.id,
    requirementId,
    position: wire.position,
    title: wire.title,
    acceptanceCriteria: wire.acceptanceCriteria,
    verificationType: wire.verificationType,
    testIdentifier: wire.testIdentifier,
    progress: wire.progress,
    progressBy: wire.progressBy,
    progressAt: wire.progressAt,
    rowVersion: wire.rowVersion,
    canSetProgress: wire.canSetProgress,
    testCategories: normalizeTestCategories(wire.testCategories),
    ...scheduleFrom(wire),
  };
}

export function normalizeRequirement(wire: RequirementWire): Requirement {
  return {
    id: wire.id,
    kind: wire.kind,
    deliveryProjectId: wire.deliveryProjectId,
    workspaceId: wire.workspaceId,
    name: wire.name,
    description: wire.description,
    version: wire.version,
    archivedAt: wire.archivedAt,
    createdAt: wire.createdAt,
    updatedAt: wire.updatedAt,
    legacyChecklistId: wire.legacyChecklistId,
    items: wire.items
      .map((item) => normalizeRequirementItem(item, wire.id))
      .sort((a, b) => a.position - b.position),
    progressCounts: wire.progressCounts,
  };
}

export function normalizeProjectRequirements(
  wire: ProjectRequirementsResponseWire,
): ProjectRequirements {
  return {
    deliveryProject: wire.deliveryProject,
    requirements: wire.requirements.map(normalizeRequirement),
    permissions: {
      canManage: wire.permissions.canManage,
      canSetProgress: wire.permissions.canSetProgress,
    },
  };
}

export function requirementCountsByProject(
  wire: RequirementsOverviewWire,
): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const group of wire.groups) {
    counts[group.deliveryProject.id] = group.requirements.filter(
      (entry) => entry.archivedAt === null,
    ).length;
  }
  return counts;
}

export function requirementCountLabel(count: number): string {
  if (count === 0) return 'No requirements';
  return `${count} ${count === 1 ? 'requirement' : 'requirements'}`;
}

function byCreation(a: Requirement, b: Requirement): number {
  const at = (a.createdAt ?? '').localeCompare(b.createdAt ?? '');
  return at !== 0 ? at : a.name.localeCompare(b.name);
}

export function requirementsOfKind(
  requirements: ReadonlyArray<Requirement>,
  kind: RequirementKind,
): Requirement[] {
  return requirements
    .filter(
      (requirement) =>
        requirement.kind === kind && !isRequirementArchived(requirement),
    )
    .sort(byCreation);
}

export function upsertRequirement(
  list: ReadonlyArray<Requirement>,
  saved: Requirement,
): Requirement[] {
  const found = list.some((entry) => entry.id === saved.id);
  return found
    ? list.map((entry) => (entry.id === saved.id ? saved : entry))
    : [...list, saved];
}

function withItems(
  requirement: Requirement,
  items: RequirementItem[],
): Requirement {
  const sorted = [...items].sort((a, b) => a.position - b.position);
  return {
    ...requirement,
    items: sorted,
    progressCounts: countProgress(sorted),
  };
}

export function upsertRequirementItem(
  list: ReadonlyArray<Requirement>,
  requirementId: string,
  saved: RequirementItem,
): Requirement[] {
  return list.map((requirement) => {
    if (requirement.id !== requirementId) return requirement;
    const found = requirement.items.some((item) => item.id === saved.id);
    const items = found
      ? requirement.items.map((item) => (item.id === saved.id ? saved : item))
      : [...requirement.items, saved];
    return withItems(requirement, items);
  });
}

export function removeRequirementItem(
  list: ReadonlyArray<Requirement>,
  requirementId: string,
  itemId: string,
): Requirement[] {
  return list.map((requirement) =>
    requirement.id === requirementId
      ? withItems(
          requirement,
          requirement.items.filter((item) => item.id !== itemId),
        )
      : requirement,
  );
}

export function reorderedItemIds(
  items: ReadonlyArray<Pick<RequirementItem, 'id'>>,
  itemId: string,
  delta: -1 | 1,
): string[] | null {
  const from = items.findIndex((item) => item.id === itemId);
  const to = from + delta;
  if (from < 0 || to < 0 || to >= items.length) return null;
  const ids = items.map((item) => item.id);
  [ids[from], ids[to]] = [ids[to], ids[from]];
  return ids;
}

export function withItemOrder(
  requirement: Requirement,
  itemIds: ReadonlyArray<string>,
): Requirement {
  const byId = new Map(requirement.items.map((item) => [item.id, item]));
  const items = itemIds
    .map((id) => byId.get(id))
    .filter((item): item is RequirementItem => item !== undefined)
    .map((item, position) => ({ ...item, position }));
  return { ...requirement, items, progressCounts: countProgress(items) };
}

function trimmedOrNull(value: string): string | null {
  return value.trim() || null;
}

export function blankRequirementDraft(): RequirementDraft {
  return { name: '', description: '', stories: [blankStoryRow()] };
}

export function requirementDraftFrom(
  requirement: Requirement,
): RequirementDraft {
  return {
    name: requirement.name,
    description: requirement.description ?? '',
    stories: [blankStoryRow()],
  };
}

export function storiesFromRows(
  rows: ReadonlyArray<StoryRowDraft>,
): RequirementItemInput[] {
  return rows.filter((row) => !isBlankStory(row)).map(newStoryPayload);
}

export function editStoryRow(
  rows: ReadonlyArray<StoryRowDraft>,
  index: number,
  patch: Partial<StoryRowDraft>,
): StoryRowDraft[] {
  return rows.map((row, at) => (at === index ? { ...row, ...patch } : row));
}

export function addStoryRow(
  rows: ReadonlyArray<StoryRowDraft>,
  afterIndex = rows.length - 1,
): StoryRowDraft[] {
  const at = Math.min(Math.max(afterIndex + 1, 0), rows.length);
  return [...rows.slice(0, at), blankStoryRow(), ...rows.slice(at)];
}

export function removeStoryRow(
  rows: ReadonlyArray<StoryRowDraft>,
  index: number,
): StoryRowDraft[] {
  const rest = rows.filter((_, at) => at !== index);
  return rest.length > 0 ? rest : [blankStoryRow()];
}

export function pasteIntoStoryRows(
  rows: ReadonlyArray<StoryRowDraft>,
  index: number,
  pasted: string,
): StoryRowDraft[] | null {
  const lines = pasted
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
  if (lines.length < 2) return null;
  const target = rows[index];
  const [first = '', ...rest] = lines;
  const filled =
    target && !target.title.trim()
      ? [{ ...target, title: first }, ...rest.map(blankStoryRow)]
      : [...(target ? [target] : []), ...lines.map(blankStoryRow)];
  return [...rows.slice(0, index), ...filled, ...rows.slice(index + 1)];
}

export function requirementDraftError(
  draft: RequirementDraft,
  kind: RequirementKind,
): string | null {
  const name = draft.name.trim();
  const singular = kindCopy(kind).singular;
  if (!name) return `Give the ${singular} a name.`;
  if (name.length > REQUIREMENT_NAME_MAX)
    return `Keep the name under ${REQUIREMENT_NAME_MAX} characters.`;
  const long = storiesFromRows(draft.stories).find(
    (story) => story.title.length > REQUIREMENT_ITEM_TITLE_MAX,
  );
  if (draft.stories.some(isUntitledStory))
    return `Give each ${kindCopy(kind).item.toLowerCase()} a title.`;
  if (long)
    return `Keep each ${kindCopy(kind).item.toLowerCase()} under ${REQUIREMENT_ITEM_TITLE_MAX} characters.`;
  return null;
}

export function createRequirementPayload(
  kind: RequirementKind,
  draft: RequirementDraft,
): CreateRequirementInput {
  const body: CreateRequirementInput = { kind, name: draft.name.trim() };
  const description = trimmedOrNull(draft.description);
  if (description) body.description = description;
  const items = storiesFromRows(draft.stories);
  if (items.length > 0) body.items = items;
  return body;
}

export function updateRequirementPayload(
  requirement: Pick<Requirement, 'name' | 'description' | 'version'>,
  draft: RequirementDraft,
): UpdateRequirementInput | null {
  const body: UpdateRequirementInput = { expectedVersion: requirement.version };
  const name = draft.name.trim();
  const description = trimmedOrNull(draft.description);
  if (name !== requirement.name) body.name = name;
  if (description !== (requirement.description ?? null))
    body.description = description;
  return Object.keys(body).length > 1 ? body : null;
}

export function blankItemDraft(): RequirementItemDraft {
  return {
    title: '',
    acceptanceCriteria: '',
    verificationType: 'manual',
    testIdentifier: '',
  };
}

export function itemDraftFromRequirementItem(
  item: RequirementItem,
): RequirementItemDraft {
  return {
    title: item.title,
    acceptanceCriteria: item.acceptanceCriteria ?? '',
    verificationType: item.verificationType,
    testIdentifier: item.testIdentifier ?? '',
  };
}

export function requirementItemDraftError(
  draft: RequirementItemDraft,
  itemLabel: string,
): string | null {
  const title = draft.title.trim();
  if (!title) return `Give the ${itemLabel.toLowerCase()} a title.`;
  if (title.length > REQUIREMENT_ITEM_TITLE_MAX) {
    return `Keep the title under ${REQUIREMENT_ITEM_TITLE_MAX} characters.`;
  }
  if (draft.acceptanceCriteria.trim().length > ACCEPTANCE_CRITERIA_MAX) {
    return `Keep the acceptance criteria under ${ACCEPTANCE_CRITERIA_MAX} characters.`;
  }
  return null;
}

function testIdentifierOf(draft: RequirementItemDraft): string | null {
  return needsTestIdentifier(draft.verificationType)
    ? trimmedOrNull(draft.testIdentifier)
    : null;
}

export function createItemPayload(
  draft: RequirementItemDraft,
): RequirementItemInput {
  return {
    title: draft.title.trim(),
    acceptanceCriteria: trimmedOrNull(draft.acceptanceCriteria),
    verificationType: draft.verificationType,
    testIdentifier: testIdentifierOf(draft),
  };
}

export function updateItemPayload(
  item: RequirementItem,
  draft: RequirementItemDraft,
): UpdateStoryRequest | null {
  const next = createItemPayload(draft);
  const body: UpdateStoryRequest = {
    expectedRowVersion: item.rowVersion,
  };
  if (next.title !== item.title) body.title = next.title;
  if (next.acceptanceCriteria !== item.acceptanceCriteria)
    body.acceptanceCriteria = next.acceptanceCriteria ?? null;
  if (next.verificationType !== item.verificationType)
    body.verificationType = next.verificationType;
  if ((next.testIdentifier ?? null) !== item.testIdentifier)
    body.testIdentifier = next.testIdentifier ?? null;
  return Object.keys(body).length > 1 ? body : null;
}

export interface RequirementError {
  message: string;
  stale: boolean;
}

function statusFallback(status: number | null, fallback: string): string {
  if (status === 403) return 'Your role cannot make this change.';
  if (status === 404)
    return 'This Project or requirement no longer exists, or you are not in its team.';
  return fallback;
}

export function requirementError(
  cause: unknown,
  fallback: string,
): RequirementError {
  const coded = qaCodeMessage(cause);
  if (coded) return { message: coded, stale: isStaleCode(cause) };
  return {
    message: statusFallback(errorStatus(cause), fallback),
    stale: false,
  };
}
