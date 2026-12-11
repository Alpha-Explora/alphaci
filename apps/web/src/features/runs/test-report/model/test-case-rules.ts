import type { TestCase, TestCaseStatus } from '@/shared/api/contracts';
import { stripAnsi } from '@/shared/ui/strip-ansi';

const STATUSES: readonly TestCaseStatus[] = [
  'passed',
  'failed',
  'flaky',
  'skipped',
];

type Loose = Record<string, unknown>;

function record(value: unknown): Loose | null {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    ? (value as Loose)
    : null;
}

function text(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined;
  const plain = stripAnsi(value);
  return plain.trim() !== '' ? plain : undefined;
}

function count(value: unknown): number | undefined {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0
    ? value
    : undefined;
}

function stepsOf(value: unknown): TestCase['steps'] {
  if (!Array.isArray(value)) return undefined;
  const steps = value.flatMap((entry) => {
    const step = record(entry);
    const title = text(step?.title);
    if (!step || !title) return [];
    return [
      {
        title,
        durationMs: count(step.durationMs),
        failed: step.failed === true,
      },
    ];
  });
  return steps.length > 0 ? steps : undefined;
}

function notesOf(value: unknown): TestCase['notes'] {
  if (!Array.isArray(value)) return undefined;
  const notes = value.flatMap((entry) => {
    const note = record(entry);
    const type = text(note?.type);
    const body = text(note?.text);
    return type && body ? [{ type, text: body }] : [];
  });
  return notes.length > 0 ? notes : undefined;
}

function errorOf(value: unknown): TestCase['error'] {
  const error = record(value);
  const message = text(error?.message);
  return message ? { message, location: text(error?.location) } : undefined;
}

function caseOf(value: unknown): TestCase | null {
  const raw = record(value);
  const title = text(raw?.title);
  const status = STATUSES.find((known) => known === raw?.status);
  if (!raw || !title || !status) return null;
  return {
    title,
    status,
    file: text(raw.file),
    line: count(raw.line),
    project: text(raw.project),
    durationMs: count(raw.durationMs),
    retries: count(raw.retries),
    description: text(raw.description),
    notes: notesOf(raw.notes),
    steps: stepsOf(raw.steps),
    error: errorOf(raw.error),
  };
}

export function normalizeTestCases(value: unknown): TestCase[] | null {
  if (!Array.isArray(value)) return null;
  return value.map(caseOf).filter((entry): entry is TestCase => entry !== null);
}

export function casesFromPasses(
  passes: readonly string[] | undefined,
): TestCase[] {
  return (passes ?? []).map((title) => ({ title, status: 'passed' as const }));
}

const STATUS_WORDS: Record<TestCaseStatus, string> = {
  passed: 'Passed',
  failed: 'Failed',
  flaky: 'Passed on retry',
  skipped: 'Skipped',
};

export function testCaseStatusWord(status: TestCaseStatus): string {
  return STATUS_WORDS[status];
}

export type TestCaseTone = 'success' | 'danger' | 'warning' | 'muted';

const STATUS_TONES: Record<TestCaseStatus, TestCaseTone> = {
  passed: 'success',
  failed: 'danger',
  flaky: 'warning',
  skipped: 'muted',
};

export function testCaseTone(status: TestCaseStatus): TestCaseTone {
  return STATUS_TONES[status];
}

export function testCaseName(test: Pick<TestCase, 'title'>): string {
  const parts = test.title.split(' > ');
  const named =
    parts.length > 1 &&
    /\.(spec|test|e2e-spec)\.[cm]?[jt]sx?$/.test(parts[0] ?? '')
      ? parts.slice(1)
      : parts;
  return named.join(' › ');
}

export function durationLabel(ms: number | undefined): string | null {
  if (ms === undefined) return null;
  return ms >= 1000 ? `${(ms / 1000).toFixed(1)} s` : `${String(ms)} ms`;
}

export function testCaseMeta(test: TestCase): string {
  const where = test.file
    ? `${test.file}${test.line !== undefined ? `:${String(test.line)}` : ''}`
    : null;
  const retries = test.retries
    ? `${String(test.retries)} ${test.retries === 1 ? 'retry' : 'retries'}`
    : null;
  return [where, test.project ?? null, durationLabel(test.durationMs), retries]
    .filter((part): part is string => Boolean(part))
    .join(' · ');
}

export function noteLabel(type: string): string {
  if (type.toLowerCase() === 'visual') return 'Screenshot';
  return type.charAt(0).toUpperCase() + type.slice(1);
}

export function hasTestDetail(test: TestCase): boolean {
  return Boolean(test.error) || (test.steps?.length ?? 0) > 0;
}

export function orderTestCases(cases: readonly TestCase[]): TestCase[] {
  const rank: Record<TestCaseStatus, number> = {
    failed: 0,
    flaky: 1,
    passed: 2,
    skipped: 3,
  };
  return cases
    .map((test, index) => ({ test, index }))
    .sort(
      (a, b) => rank[a.test.status] - rank[b.test.status] || a.index - b.index,
    )
    .map(({ test }) => test);
}

export function testListHeading(
  cases: readonly TestCase[],
  total: number | null | undefined,
): string {
  const listed = cases.length;
  const failed = cases.filter((test) => test.status === 'failed').length;
  const head =
    total !== null && total !== undefined && total > listed
      ? `${String(listed)} of ${String(total)} tests listed`
      : `${String(listed)} ${listed === 1 ? 'test' : 'tests'}`;
  return failed > 0 ? `${head} · ${String(failed)} failed` : head;
}

export function testListStartsOpen(cases: readonly TestCase[]): boolean {
  return cases.some((test) => test.status === 'failed');
}
