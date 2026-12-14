import type { AppRole } from '@/shared/api/contracts';
import { ApiError } from '@/shared/api/request';

import { apiErrorReason } from './api-error-reason';
import type {
  VisualBranch,
  VisualChecksResponse,
  VisualSnapshot,
  VisualSnapshotStatus,
} from './visual-check-types';

const VISUAL_BRANCHES: readonly string[] = ['uat', 'main'];

export function isVisualBranch(branch: string): branch is VisualBranch {
  return VISUAL_BRANCHES.includes(branch);
}

export function visualRequestRunId(
  runId: number | null | undefined,
): number | null {
  return typeof runId === 'number' && Number.isInteger(runId) && runId > 0
    ? runId
    : null;
}

export function visualImageUrl(
  apiBaseUrl: string,
  path: string | null,
): string | null {
  if (!path || !path.startsWith('/') || path.startsWith('//')) return null;
  return `${apiBaseUrl.replace(/\/+$/, '')}${path}`;
}

export function withImageUrls(
  response: VisualChecksResponse,
  apiBaseUrl: string,
): VisualChecksResponse {
  if (response.runId === null) return response;
  return {
    ...response,
    snapshots: response.snapshots.map((snapshot) => ({
      ...snapshot,
      baselineUrl: visualImageUrl(apiBaseUrl, snapshot.baselineUrl),
      actualUrl: visualImageUrl(apiBaseUrl, snapshot.actualUrl),
      diffUrl: visualImageUrl(apiBaseUrl, snapshot.diffUrl),
    })),
  };
}

export type VisualImageKind = 'reference' | 'new' | 'diff';

export const VISUAL_IMAGE_LABEL: Record<VisualImageKind, string> = {
  reference: 'reference',
  new: 'new',
  diff: 'diff',
};

export function visualImageFor(
  snapshot: VisualSnapshot,
  kind: VisualImageKind,
): string | null {
  if (kind === 'reference') return snapshot.baselineUrl;
  return kind === 'new' ? snapshot.actualUrl : snapshot.diffUrl;
}

export function visualDownloadKey(name: string, kind: VisualImageKind): string {
  return `${name}|${kind}`;
}

const FILE_PART_MAX = 60;

function filePart(raw: string | null | undefined): string {
  return (raw ?? '')
    .toLowerCase()
    .replace(/\.(png|jpe?g|webp)$/, '')
    .replace(/[^a-z0-9._-]+/g, '-')
    .replace(/^[-.]+|[-.]+$/g, '')
    .slice(0, FILE_PART_MAX);
}

export function visualDownloadFileName(input: {
  repoFullName: string | null | undefined;
  branch: string;
  name: string;
  kind: VisualImageKind;
}): string {
  const repo = filePart(input.repoFullName?.split('/').pop());
  const parts = [
    repo,
    filePart(input.branch),
    filePart(input.name) || 'snapshot',
    input.kind,
  ];
  return `${parts.filter(Boolean).join('-')}.png`;
}

export function visualDownloadError(
  name: string,
  kind: VisualImageKind,
): string {
  return `The ${VISUAL_IMAGE_LABEL[kind]} image of ${name} could not be downloaded. Try again.`;
}

export interface VisualGroups {
  changed: VisualSnapshot[];
  added: VisualSnapshot[];
  passed: VisualSnapshot[];
}

function byName(a: VisualSnapshot, b: VisualSnapshot): number {
  return a.name.localeCompare(b.name);
}

export function groupSnapshots(
  snapshots: readonly VisualSnapshot[],
): VisualGroups {
  const pick = (status: VisualSnapshotStatus) =>
    snapshots.filter((snapshot) => snapshot.status === status).sort(byName);
  return {
    changed: pick('changed'),
    added: pick('new'),
    passed: pick('passed'),
  };
}

export interface VisualCounts {
  changed: number;
  added: number;
  passed: number;
}

export function visualCounts(
  snapshots: readonly VisualSnapshot[],
): VisualCounts {
  const groups = groupSnapshots(snapshots);
  return {
    changed: groups.changed.length,
    added: groups.added.length,
    passed: groups.passed.length,
  };
}

export function visualHeader(counts: VisualCounts): string {
  const parts = [
    counts.changed > 0 ? `${String(counts.changed)} changed` : null,
    counts.added > 0 ? `${String(counts.added)} new` : null,
    counts.passed > 0 ? `${String(counts.passed)} unchanged` : null,
  ].filter((part): part is string => part !== null);
  return [
    'Visual checks',
    ...(parts.length > 0 ? parts : ['no screenshots captured']),
  ].join(' · ');
}

export const VISUAL_OFF_LABEL = 'Visual: off for this repo';

function showsVisualOff(
  response: VisualChecksResponse | null,
  captureOn: boolean | null,
): boolean {
  if (captureOn !== false) return false;
  return (
    !response || response.runId === null || response.snapshots.length === 0
  );
}

export function visualChipLabel(
  response: VisualChecksResponse | null,
  captureOn: boolean | null = null,
): string | null {
  if (showsVisualOff(response, captureOn)) return VISUAL_OFF_LABEL;
  if (!response) return null;
  const { changed } = visualCounts(response.snapshots);
  return changed > 0 ? `Visual: ${String(changed)} changed` : null;
}

export function inheritsUatReferences(
  snapshots: readonly VisualSnapshot[],
): boolean {
  return snapshots.some((snapshot) => snapshot.inheritedFrom === 'uat');
}

export function visualEmptyMessage(
  branch: string,
  captureOn: boolean | null = null,
): string {
  if (captureOn === false) {
    return `Visual testing is off in this repository's workflow, so no screenshots are taken on ${branch}.`;
  }
  return `No visual checks reported for ${branch} yet. They run with the browser tests after each deploy.`;
}

export function studioVisualSummary(
  response: VisualChecksResponse | null,
  branch: string,
  captureOn: boolean | null = null,
): string {
  if (showsVisualOff(response, captureOn)) return VISUAL_OFF_LABEL;
  if (!response || response.runId === null)
    return `Visual: not captured on ${branch} yet`;
  const counts = visualCounts(response.snapshots);
  const parts = [
    counts.changed > 0 ? `${String(counts.changed)} changed` : null,
    counts.added > 0 ? `${String(counts.added)} new` : null,
  ].filter((part): part is string => part !== null);
  if (parts.length > 0) return `Visual: ${parts.join(' · ')}`;
  return response.snapshots.length > 0
    ? 'Visual: no changes'
    : 'Visual: no screenshots captured';
}

export function visualNeedsReview(
  response: VisualChecksResponse | null,
): boolean {
  if (!response) return false;
  const counts = visualCounts(response.snapshots);
  return counts.changed + counts.added > 0;
}

export function isApprovable(snapshot: VisualSnapshot): boolean {
  return (
    snapshot.status !== 'passed' &&
    !snapshot.approved &&
    snapshot.actualUrl !== null
  );
}

export function approvableNames(
  snapshots: readonly VisualSnapshot[],
): string[] {
  const groups = groupSnapshots(snapshots);
  return [...groups.changed, ...groups.added]
    .filter(isApprovable)
    .map((snapshot) => snapshot.name);
}

export function approveAllLabel(count: number): string {
  return `Approve all (${String(count)})`;
}

export const APPROVE_ONE_LABEL = 'Approve new look';

export const NEW_SNAPSHOT_NOTE =
  'No reference yet — approve to make this the reference.';

const APPROVER_ROLES: readonly AppRole[] = ['member', 'lead', 'admin'];

export const VISUAL_ROLE_NOTE =
  'Only Developers, Product owners and admins can approve visual changes.';

export type VisualReadOnlyReason = 'role' | 'not-latest';

export function visualReadOnlyReason(input: {
  canApprove: boolean;
  appRole: AppRole | null | undefined;
  roleForbidden: boolean;
}): VisualReadOnlyReason | null {
  const roleMayApprove =
    input.appRole != null && APPROVER_ROLES.includes(input.appRole);
  if (input.roleForbidden || !roleMayApprove) return 'role';
  return input.canApprove ? null : 'not-latest';
}

export function visualReadOnlyNote(
  reason: VisualReadOnlyReason,
  branch: string,
): string {
  return reason === 'role'
    ? VISUAL_ROLE_NOTE
    : `This is not the latest visual run for ${branch}, so it can't be approved here.`;
}

export function markApproved(
  response: VisualChecksResponse,
  approved: readonly string[],
): VisualChecksResponse {
  if (response.runId === null) return response;
  const names = new Set(approved);
  return {
    ...response,
    snapshots: response.snapshots.map((snapshot) =>
      names.has(snapshot.name) ? { ...snapshot, approved: true } : snapshot,
    ),
  };
}

export type VisualApproveErrorKind =
  'superseded' | 'not-approvable' | 'forbidden' | 'not-found' | 'failed';

export interface VisualApproveError {
  kind: VisualApproveErrorKind;
  message: string;
  latestRunId: number | null;
  names: string[];
}

function errorBody(cause: unknown): Record<string, unknown> | null {
  if (!(cause instanceof ApiError)) return null;
  const body = cause.details;
  return typeof body === 'object' && body !== null
    ? (body as Record<string, unknown>)
    : null;
}

function bodyCode(body: Record<string, unknown> | null): string {
  return typeof body?.code === 'string' ? body.code.toUpperCase() : '';
}

function bodyNames(body: Record<string, unknown> | null): string[] {
  const names = body?.names;
  return Array.isArray(names)
    ? names.filter((name): name is string => typeof name === 'string')
    : [];
}

function bodyRunId(body: Record<string, unknown> | null): number | null {
  return typeof body?.latestRunId === 'number' ? body.latestRunId : null;
}

function notApprovableMessage(names: readonly string[]): string {
  const subject = names.length === 0 ? 'some screenshots' : names.join(', ');
  return `Nothing was approved: ${subject} can't be approved — already passing, unknown, or without a captured screenshot.`;
}

const CODE_KINDS: Readonly<Record<string, VisualApproveErrorKind>> = {
  VISUAL_RUN_SUPERSEDED: 'superseded',
  VISUAL_NOT_APPROVABLE: 'not-approvable',
  VISUAL_APPROVE_ROLE_FORBIDDEN: 'forbidden',
  VISUAL_RUN_NOT_FOUND: 'not-found',
};

const FIXED_MESSAGES: Readonly<
  Record<Exclude<VisualApproveErrorKind, 'not-approvable' | 'failed'>, string>
> = {
  superseded:
    'Not approved: a newer visual run has been reported for this branch. Load it and approve its screenshots instead.',
  forbidden: VISUAL_ROLE_NOTE,
  'not-found':
    'Not approved: that visual run is no longer available. Load the latest run and try again.',
};

export function visualApproveError(cause: unknown): VisualApproveError {
  const body = errorBody(cause);
  const kind = CODE_KINDS[bodyCode(body)] ?? 'failed';
  const names = kind === 'not-approvable' ? bodyNames(body) : [];
  let message: string;
  if (kind === 'not-approvable') message = notApprovableMessage(names);
  else if (kind === 'failed')
    message = apiErrorReason(
      cause,
      'The approval could not be saved. Try again in a moment.',
    );
  else message = FIXED_MESSAGES[kind];
  return {
    kind,
    message,
    latestRunId: kind === 'superseded' ? bodyRunId(body) : null,
    names,
  };
}

export function offersLoadLatest(error: VisualApproveError | null): boolean {
  return error?.kind === 'superseded' || error?.kind === 'not-found';
}
