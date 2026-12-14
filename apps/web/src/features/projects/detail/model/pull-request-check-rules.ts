import type { StageId } from '@/shared/api/contracts';

import { stageName } from './pipeline-run-card-rules';

export interface ReadableCheck {
  name: string;
  status: string;
  conclusion: string | null;
  id?: number | null;
  kind?: 'check-run' | 'status';
  workflowName?: string | null;
  event?: string | null;
  jobId?: number | null;
  title?: string | null;
  summary?: string | null;
  description?: string | null;
  annotations?: readonly unknown[];
}

export type CheckTone = 'success' | 'failure' | 'running' | 'neutral';

const FAILED_CONCLUSIONS = new Set([
  'failure',
  'timed_out',
  'error',
  'startup_failure',
]);

export function pullRequestCheckTone(
  check: Pick<ReadableCheck, 'status' | 'conclusion'>,
): CheckTone {
  if (check.status !== 'completed') return 'running';
  if (check.conclusion === 'success') return 'success';
  if (check.conclusion && FAILED_CONCLUSIONS.has(check.conclusion))
    return 'failure';
  return 'neutral';
}

export interface ChecksSummary {
  total: number;
  passed: number;
  failed: number;
  running: number;
  other: number;
  label: string;
}

function countLabel(count: number, one: string, many: string): string {
  return `${String(count)} ${count === 1 ? one : many}`;
}

export function summarizePullRequestChecks(
  checks: readonly ReadableCheck[],
): ChecksSummary {
  const counts: Record<CheckTone, number> = {
    success: 0,
    failure: 0,
    running: 0,
    neutral: 0,
  };
  for (const check of checks) counts[pullRequestCheckTone(check)] += 1;

  const parts = [
    countLabel(checks.length, 'check', 'checks'),
    `${String(counts.success)} passed`,
  ];
  if (counts.failure > 0) parts.push(`${String(counts.failure)} failed`);
  if (counts.running > 0) parts.push(`${String(counts.running)} running`);
  if (counts.neutral > 0)
    parts.push(`${String(counts.neutral)} skipped or neutral`);

  return {
    total: checks.length,
    passed: counts.success,
    failed: counts.failure,
    running: counts.running,
    other: counts.neutral,
    label: parts.join(' · '),
  };
}

export function checksStartExpanded(summary: ChecksSummary): boolean {
  return summary.failed > 0 || summary.running > 0;
}

const STAGE_ORDER: readonly StageId[] = [
  'access',
  'quality',
  'package',
  'verify',
];
const STAGE_STATUS = /^alphaci\/(access|quality|package|verify)$/;

export function stageOfCheck(check: ReadableCheck): StageId | null {
  if (check.kind === 'check-run') return null;
  const match = STAGE_STATUS.exec(check.name);
  return match ? (match[1] as StageId) : null;
}

export interface StagePill {
  stage: StageId;
  label: string;
  tone: CheckTone;
  mark: string;
}

const MARKS: Record<CheckTone, string> = {
  success: '✓',
  failure: '✗',
  running: '•',
  neutral: '•',
};

export function stagePills(checks: readonly ReadableCheck[]): StagePill[] {
  return STAGE_ORDER.flatMap((stage) => {
    const check = checks.find((candidate) => stageOfCheck(candidate) === stage);
    if (!check) return [];
    const tone = pullRequestCheckTone(check);
    return [{ stage, label: stageName(stage), tone, mark: MARKS[tone] }];
  });
}

export const OTHER_CHECKS_GROUP = 'Other checks';

export interface CheckRow<T extends ReadableCheck = ReadableCheck> {
  key: string;
  check: T;
  tone: CheckTone;
  qualifier: string | null;
}

export interface CheckGroup<T extends ReadableCheck = ReadableCheck> {
  name: string;
  rows: CheckRow<T>[];
  tone: CheckTone;
}

const TONE_RANK: Record<CheckTone, number> = {
  failure: 0,
  running: 1,
  success: 2,
  neutral: 3,
};

function byTone(left: { tone: CheckTone }, right: { tone: CheckTone }): number {
  return TONE_RANK[left.tone] - TONE_RANK[right.tone];
}

function qualifierOf(check: ReadableCheck): string | null {
  const parts = [check.workflowName, check.event].filter(
    (part): part is string => Boolean(part),
  );
  return parts.length > 0 ? parts.join(' · ') : null;
}

function rowKey(check: ReadableCheck, index: number): string {
  return check.id != null
    ? `id-${String(check.id)}`
    : `${check.name}-${String(index)}`;
}

function nameUses(checks: readonly ReadableCheck[]): Map<string, number> {
  const uses = new Map<string, number>();
  for (const check of checks)
    uses.set(check.name, (uses.get(check.name) ?? 0) + 1);
  return uses;
}

export function groupPullRequestChecks<T extends ReadableCheck>(
  checks: readonly T[],
): CheckGroup<T>[] {
  const rest = checks
    .map((check, index) => ({ check, index }))
    .filter(({ check }) => stageOfCheck(check) === null);
  const uses = nameUses(rest.map(({ check }) => check));

  const groups = new Map<string, CheckRow<T>[]>();
  for (const { check, index } of rest) {
    const name = check.workflowName || OTHER_CHECKS_GROUP;
    const rows = groups.get(name) ?? [];
    rows.push({
      key: rowKey(check, index),
      check,
      tone: pullRequestCheckTone(check),
      qualifier: (uses.get(check.name) ?? 0) > 1 ? qualifierOf(check) : null,
    });
    groups.set(name, rows);
  }

  return [...groups.entries()]
    .map(([name, rows]) => {
      const sorted = [...rows].sort(byTone);
      return { name, rows: sorted, tone: sorted[0]?.tone ?? 'neutral' };
    })
    .sort(
      (left, right) => byTone(left, right) || groupOrder(left.name, right.name),
    );
}

function groupOrder(left: string, right: string): number {
  if (left === OTHER_CHECKS_GROUP) return right === OTHER_CHECKS_GROUP ? 0 : 1;
  return right === OTHER_CHECKS_GROUP ? -1 : 0;
}

export function checkHasDetail(check: ReadableCheck): boolean {
  return Boolean(
    check.title ||
    check.summary ||
    check.description ||
    (check.annotations && check.annotations.length > 0) ||
    check.jobId != null,
  );
}

export function checkStartsOpen(
  row: Pick<CheckRow, 'check' | 'tone'>,
): boolean {
  return row.tone === 'failure' && checkHasDetail(row.check);
}

export function annotationLocation(annotation: {
  path: string;
  line: number | null;
}): string {
  return annotation.line != null
    ? `${annotation.path}:${String(annotation.line)}`
    : annotation.path;
}

export function annotationTone(
  level: string,
): 'failure' | 'warning' | 'neutral' {
  if (level === 'failure') return 'failure';
  if (level === 'warning') return 'warning';
  return 'neutral';
}
