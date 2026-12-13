import type {
  AppRole,
  HeadStatusWire,
  MyQaItemsFeedItemWire,
  ProjectMyQaItemsWire,
  ProjectQaCurrentRunWire,
  ProjectQaRunItemWire,
  ProjectQaRunWire,
} from '@/shared/api/contracts';

import { lockedIterationNumber } from './iteration-rules';
import { automationByRepositoryFrom } from './project-run-automation-rules';
import {
  normalizeAutomatedResult,
  normalizeRunAutomation,
} from './qa-automation-rules';
import { QA_ERROR_MESSAGES } from './qa-error-messages';
import { QA_ITEM_STATUSES, shortSha, statusShowsDefect } from './qa-run-rules';
import type {
  QaItemDraft,
  QaRunItemStatus,
  QaRunSummaryCounts,
} from './qa-run-types';
import {
  canReopenProjectRun,
  canSetVerification,
  normalizeRequirementItem,
} from './requirement-rules';
import type { RequirementItem, RequirementKind } from './requirement-types';
import {
  canManageTestCases,
  countTestCases,
  normalizeRunTestCategories,
} from './test-case-rules';
import type {
  HeadStatus,
  MyItemsBucket,
  ProjectFeedItem,
  ProjectMyItems,
  ProjectQaRun,
  ProjectQaRunItem,
  ProjectQaRunPermissions,
  ProjectRunCurrent,
  ProjectRunGroup,
  SetVerificationInput,
} from './project-run-types';

type Role = AppRole | null | undefined;

export const VERIFICATION_STATUSES: ReadonlyArray<QaRunItemStatus> = [
  'pending',
  'passed',
  'failed',
];

export const FAILED_RETURNS_NOTE =
  'Failed sends this story back to the Developers: its Progress returns to In progress.';

export function normalizeHeadStatus(wire: HeadStatusWire): HeadStatus {
  const { projectId, repoFullName, runSha, currentSha } = wire;
  return {
    projectId,
    repoFullName,
    runSha,
    currentSha,
    moved:
      wire.moved ||
      (runSha !== null && currentSha !== null && runSha !== currentSha),
  };
}

export function normalizeHeads(
  wire: ReadonlyArray<HeadStatusWire>,
): HeadStatus[] {
  return wire.map(normalizeHeadStatus);
}

export function normalizeProjectRunItem(
  wire: ProjectQaRunItemWire,
): ProjectQaRunItem {
  return {
    id: wire.id,
    runId: wire.runId,
    position: wire.position,
    title: wire.title,
    acceptanceCriteria: wire.acceptanceCriteria,
    requirementId: wire.requirementId,
    requirementName: wire.requirementName ?? 'Requirement',
    requirementKind: wire.requirementKind ?? 'system',
    verificationType: wire.verificationType,
    testIdentifier: wire.testIdentifier,
    status: wire.status,
    notes: wire.notes,
    defectSeverity: wire.defectSeverity,
    reproductionSteps: wire.reproductionSteps,
    fixRequest: wire.fixRequest,
    verifiedBy: wire.verifiedBy,
    verifiedAt: wire.verifiedAt,
    rowVersion: wire.rowVersion,
    progress: wire.progress,
    sourceItemId: wire.sourceItemId,
    canUpdate: wire.canUpdate,
    automated: wire.automated ? normalizeAutomatedResult(wire.automated) : null,
    attachmentCount: wire.attachmentCount,
    attachments: wire.attachments ?? [],
    testCategories: normalizeRunTestCategories(wire.testCategories),
    poAcceptance: wire.poAcceptance,
  };
}

const DEFECT_STATUSES: ReadonlyArray<QaRunItemStatus> = ['failed', 'blocked'];

export function summarizeRunItems(
  items: ReadonlyArray<Pick<ProjectQaRunItem, 'status' | 'defectSeverity'>>,
): QaRunSummaryCounts {
  const byStatus = Object.fromEntries(
    QA_ITEM_STATUSES.map((status) => [status, 0]),
  ) as Record<QaRunItemStatus, number>;
  let openDefects = 0;
  let blockers = 0;
  for (const item of items) {
    byStatus[item.status] += 1;
    if (!DEFECT_STATUSES.includes(item.status)) continue;
    openDefects += 1;
    if (item.defectSeverity === 'blocker') blockers += 1;
  }
  return { total: items.length, byStatus, openDefects, blockers };
}

export function isRunLocked(run: Pick<ProjectQaRun, 'iteration'>): boolean {
  return lockedIterationNumber(run.iteration) !== null;
}

export function lockDeliveredRun(run: ProjectQaRun): ProjectQaRun {
  if (!isRunLocked(run)) return run;
  return {
    ...run,
    permissions: {
      canSetVerification: false,
      canSignOff: false,
      canReopen: false,
      canDispatch: false,
      canManageTestCases: false,
      canRecordTestCases: false,
      canAccept: false,
    },
    items: run.items.map((item) => ({ ...item, canUpdate: false })),
    attachments: { ...run.attachments, canAdd: false },
  };
}

export function normalizeProjectRun(wire: ProjectQaRunWire): ProjectQaRun {
  const items = wire.items
    .map(normalizeProjectRunItem)
    .sort((a, b) => a.position - b.position);
  const repositories = normalizeHeads(wire.repositories);
  return lockDeliveredRun({
    id: wire.id,
    deliveryProjectId: wire.deliveryProjectId,
    deliveryProjectName: wire.deliveryProjectName,
    status: wire.status,
    signoff: wire.signoff,
    stale: wire.stale || repositories.some((head) => head.moved),
    requirementsChanged: wire.requirementsChanged,
    createdBy: wire.createdBy,
    createdAt: wire.createdAt,
    summary: summarizeRunItems(items),
    repositories,
    items,
    permissions: wire.permissions,
    automation: normalizeRunAutomation(wire.automation),
    automationByRepository: automationByRepositoryFrom(
      wire.automationByRepository,
    ),
    attachments: wire.attachments,
    iteration: wire.iteration,
  });
}

export function normalizeProjectRunCurrent(
  wire: ProjectQaCurrentRunWire,
): ProjectRunCurrent {
  const run = wire.run ? normalizeProjectRun(wire.run) : null;
  return {
    run,
    heads: normalizeHeads(wire.heads),
    stale: wire.stale || run?.stale === true,
    requirementsChanged: run?.requirementsChanged === true,
  };
}

export function resolveProjectRunPermissions(
  run: Pick<ProjectQaRun, 'permissions'> | null,
  role: Role,
): ProjectQaRunPermissions {
  if (run) return run.permissions;
  const verifier = canSetVerification(role);
  return {
    canSetVerification: verifier,
    canSignOff: verifier,
    canReopen: canReopenProjectRun(role),
    canDispatch: verifier,
    canManageTestCases: canManageTestCases(role),
    canRecordTestCases: canManageTestCases(role),
    canAccept: false,
  };
}

export function canStartProjectRun(role: Role): boolean {
  return canSetVerification(role);
}

export function canVerifyItem(
  item: Pick<ProjectQaRunItem, 'canUpdate'>,
  run: Pick<ProjectQaRun, 'status'>,
  permissions: Pick<ProjectQaRunPermissions, 'canSetVerification'>,
): boolean {
  return (
    run.status === 'open' && permissions.canSetVerification && item.canUpdate
  );
}

export function canPass(
  item: Pick<ProjectQaRunItem, 'progress'> &
    Partial<Pick<ProjectQaRunItem, 'testCategories'>>,
): boolean {
  return (
    item.progress === 'done' &&
    countTestCases(item.testCategories ?? []).open === 0
  );
}

export function passedUnavailableReason(
  item: Pick<ProjectQaRunItem, 'progress'> &
    Partial<Pick<ProjectQaRunItem, 'testCategories'>>,
): string | null {
  if (item.progress !== 'done') return QA_ERROR_MESSAGES.QA_PROGRESS_NOT_DONE;
  return canPass(item) ? null : QA_ERROR_MESSAGES.QA_TEST_CASES_OPEN;
}

export function allowedVerificationStatuses(
  item: Pick<ProjectQaRunItem, 'canUpdate' | 'progress'> &
    Partial<Pick<ProjectQaRunItem, 'testCategories'>>,
  run: Pick<ProjectQaRun, 'status'>,
  permissions: Pick<ProjectQaRunPermissions, 'canSetVerification'>,
): QaRunItemStatus[] {
  if (!canVerifyItem(item, run, permissions)) return [];
  return VERIFICATION_STATUSES.filter(
    (status) => status !== 'passed' || canPass(item),
  );
}

export function verificationPayload(
  item: ProjectQaRunItem,
  draft: QaItemDraft,
): SetVerificationInput | null {
  const body: SetVerificationInput = {
    status: draft.status,
    expectedRowVersion: item.rowVersion,
  };
  const notes = draft.notes.trim() || null;
  if (notes !== item.notes) body.notes = notes;
  if (statusShowsDefect(draft.status))
    Object.assign(body, defectChanges(item, draft));
  const changed = draft.status !== item.status || Object.keys(body).length > 2;
  return changed ? body : null;
}

function defectChanges(
  item: ProjectQaRunItem,
  draft: QaItemDraft,
): Partial<SetVerificationInput> {
  const changes: Partial<SetVerificationInput> = {};
  const severity = draft.defectSeverity || null;
  const steps = draft.reproductionSteps.trim() || null;
  if (severity !== item.defectSeverity) changes.defectSeverity = severity;
  if (steps !== item.reproductionSteps) changes.reproductionSteps = steps;
  return changes;
}

export function repoShortName(repoFullName: string): string {
  const slash = repoFullName.lastIndexOf('/');
  return slash >= 0 ? repoFullName.slice(slash + 1) : repoFullName;
}

export function headLabel(name: string, sha: string | null): string {
  const short = shortSha(sha);
  return short ? `${repoShortName(name)} @ ${short}` : repoShortName(name);
}

export function headChangeMessage(head: HeadStatus): string | null {
  const name = repoShortName(head.repoFullName);
  if (head.runSha === null)
    return head.moved ? `${name} joined the Project since this run` : null;
  if (head.currentSha === null) return `Could not read the uat head of ${name}`;
  if (!head.moved) return null;
  return `${name} moved since this run (${shortSha(head.runSha)} → ${shortSha(head.currentSha)})`;
}

export function headChangeMessages(heads: ReadonlyArray<HeadStatus>): string[] {
  return heads
    .map(headChangeMessage)
    .filter((message): message is string => message !== null);
}

export function requirementsChangedLabel(
  run: Pick<ProjectQaRun, 'status'>,
): string {
  return run.status === 'signed_off'
    ? 'Requirements changed since sign-off'
    : 'Requirements changed since this run started';
}

export function requirementsChangedNote(
  run: Pick<ProjectQaRun, 'status'>,
): string {
  return run.status === 'signed_off'
    ? 'Merge to main stays blocked until QA verifies the change. A Product owner reopens the run: new items join it as Pending, and QA signs off again.'
    : 'New items join this run as Pending. Merge to main needs every item passed.';
}

export const PROJECT_CHANGED_SINCE_RUN =
  "The Project's code on uat changed since this run started.";

export const STALE_RUN_NOTE =
  'The run no longer covers what is on uat. Start a new run so QA verifies the current heads; its results carry over as history.';

export function repositoriesLabel(count: number): string {
  return `${count} ${count === 1 ? 'repository' : 'repositories'}`;
}

const KIND_ORDER: Record<RequirementKind, number> = {
  functional: 0,
  system: 1,
};

export function groupRunItems(
  items: ReadonlyArray<ProjectQaRunItem>,
): ProjectRunGroup[] {
  const groups = new Map<string, ProjectRunGroup & { first: number }>();
  for (const item of [...items].sort((a, b) => a.position - b.position)) {
    const key =
      item.requirementId ?? `${item.requirementKind}:${item.requirementName}`;
    const group = groups.get(key) ?? {
      key,
      requirementName: item.requirementName,
      kind: item.requirementKind,
      items: [],
      first: item.position,
    };
    group.items.push(item);
    groups.set(key, group);
  }
  return [...groups.values()]
    .sort(
      (a, b) => KIND_ORDER[a.kind] - KIND_ORDER[b.kind] || a.first - b.first,
    )
    .map((group) => ({
      key: group.key,
      requirementName: group.requirementName,
      kind: group.kind,
      items: group.items,
    }));
}

export type RunFilter = 'all' | QaRunItemStatus;

export const RUN_FILTERS: ReadonlyArray<RunFilter> = [
  'all',
  'pending',
  'failed',
  'blocked',
  'passed',
];

const RUN_FILTER_LABELS: Record<RunFilter, string> = {
  all: 'All',
  pending: 'To verify',
  failed: 'Failed',
  blocked: 'Blocked',
  passed: 'Passed',
};

export function runFilterLabel(filter: RunFilter): string {
  return RUN_FILTER_LABELS[filter];
}

const RUN_FILTER_EMPTY: Record<RunFilter, string> = {
  all: 'This run has no items.',
  pending: 'Nothing left to verify.',
  failed: 'No item has failed.',
  blocked: 'Nothing is blocked.',
  passed: 'No item has passed yet.',
};

export function runFilterEmptyText(filter: RunFilter): string {
  return RUN_FILTER_EMPTY[filter];
}

export function itemMatchesRunFilter(
  item: Pick<ProjectQaRunItem, 'status'>,
  filter: RunFilter,
): boolean {
  return filter === 'all' || item.status === filter;
}

export function runFilterCounts(
  items: ReadonlyArray<Pick<ProjectQaRunItem, 'status'>>,
): Record<RunFilter, number> {
  const counts = Object.fromEntries(
    RUN_FILTERS.map((filter) => [filter, 0]),
  ) as Record<RunFilter, number>;
  for (const item of items) {
    counts.all += 1;
    counts[item.status] += 1;
  }
  return counts;
}

export function visibleRunFilters(
  counts: Record<RunFilter, number>,
  active: RunFilter,
): RunFilter[] {
  return RUN_FILTERS.filter(
    (filter) => filter === 'all' || filter === active || counts[filter] > 0,
  );
}

export function groupOffsets(
  groups: ReadonlyArray<Pick<ProjectRunGroup, 'items'>>,
): number[] {
  return groups.map((_, index) =>
    groups.slice(0, index).reduce((sum, group) => sum + group.items.length, 0),
  );
}

export function groupPassLabel(group: Pick<ProjectRunGroup, 'items'>): string {
  const passed = group.items.filter((item) => item.status === 'passed').length;
  return `${String(passed)} of ${String(group.items.length)} passed`;
}

export function initialExpandedGroups(
  groups: ReadonlyArray<ProjectRunGroup>,
): Record<string, boolean> {
  return Object.fromEntries(
    groups.map((group) => [
      group.key,
      group.items.length === 0 ||
        group.items.some((item) => item.status !== 'passed'),
    ]),
  );
}

export function replaceRunItem(
  run: ProjectQaRun,
  item: ProjectQaRunItem,
): ProjectQaRun {
  const items = run.items.map((entry) => (entry.id === item.id ? item : entry));
  return { ...run, items, summary: summarizeRunItems(items) };
}

export const MY_ITEMS_BUCKETS: ReadonlyArray<MyItemsBucket> = [
  'returned',
  'inProgress',
  'todo',
  'readyForQa',
];

export interface BucketCopy {
  title: string;
  lede: string;
}

const BUCKET_COPY: Record<MyItemsBucket, BucketCopy> = {
  returned: {
    title: 'Returned by QA',
    lede: 'QA sent these back. Fix them, then mark them Done so QA verifies them again.',
  },
  inProgress: {
    title: 'In progress',
    lede: 'Being built now. Mark Done when it is ready for QA.',
  },
  todo: { title: 'To do', lede: 'Not started yet.' },
  readyForQa: {
    title: 'Ready for QA',
    lede: 'Done by a Developer and waiting for QA to verify on the Project run.',
  },
};

export function bucketCopy(bucket: MyItemsBucket): BucketCopy {
  return BUCKET_COPY[bucket];
}

function feedItemFrom(wire: MyQaItemsFeedItemWire): ProjectFeedItem {
  const { requirement, runId } = wire;
  return {
    requirement,
    item: normalizeRequirementItem(wire.item, requirement.id),
    runId,
    runItem: wire.runItem ? normalizeProjectRunItem(wire.runItem) : null,
  };
}

export function normalizeProjectMyItems(
  wire: ProjectMyQaItemsWire,
): ProjectMyItems {
  return {
    returned: wire.returned.map(feedItemFrom),
    inProgress: wire.inProgress.map(feedItemFrom),
    todo: wire.todo.map(feedItemFrom),
    readyForQa: wire.readyForQa.map(feedItemFrom),
  };
}

export function projectMyItemsCount(data: ProjectMyItems): number {
  return MY_ITEMS_BUCKETS.reduce((sum, bucket) => sum + data[bucket].length, 0);
}

export function feedItemKey(
  entry: Pick<ProjectFeedItem, 'requirement' | 'item'>,
): string {
  return `${entry.requirement.id}:${entry.item.id}`;
}

export function applyItemToMyItems(
  data: ProjectMyItems,
  saved: RequirementItem,
): ProjectMyItems {
  const patch = (entries: ProjectFeedItem[]) =>
    entries.map((entry) =>
      entry.item.id === saved.id && entry.requirement.id === saved.requirementId
        ? { ...entry, item: saved }
        : entry,
    );
  return {
    returned: patch(data.returned),
    inProgress: patch(data.inProgress),
    todo: patch(data.todo),
    readyForQa: patch(data.readyForQa),
  };
}

export const EMPTY_PROJECT_MY_ITEMS: ProjectMyItems = {
  returned: [],
  inProgress: [],
  todo: [],
  readyForQa: [],
};
