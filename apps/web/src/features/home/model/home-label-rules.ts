import type {
  ProjectTone,
  StageStatus,
  TeamQaDefectCounts,
  TeamQaVerificationCounts,
} from './home-types';
import type {
  BarPart,
  ReadyForProductionRow,
  UatAutomationRow,
  VerificationRow,
} from './home-persona-types';
import { timeAgo } from './home-rules';

export function countLabel(
  count: number,
  singular: string,
  plural: string,
): string {
  return `${count} ${count === 1 ? singular : plural}`;
}

export interface Badge {
  label: string;
  tone: ProjectTone;
}

const VERDICT_BADGES: Readonly<
  Record<NonNullable<VerificationRow['verdict']>, Badge>
> = {
  APPROVED: { label: 'Approved', tone: 'ok' },
  CONDITIONAL: { label: 'Conditional', tone: 'warn' },
  REJECTED: { label: 'Rejected', tone: 'danger' },
};

export function runStatusBadge(
  status: VerificationRow['status'],
  verdict: VerificationRow['verdict'],
): Badge {
  if (status === 'open') return { label: 'Open', tone: 'warn' };
  return verdict
    ? VERDICT_BADGES[verdict]
    : { label: 'Signed off', tone: 'muted' };
}

export function verificationParts(counts: TeamQaVerificationCounts): BarPart[] {
  return [
    { label: 'Passed', value: counts.passed, tone: 'ok' },
    { label: 'Failed', value: counts.failed, tone: 'danger' },
    { label: 'Blocked', value: counts.blocked, tone: 'warn' },
    { label: 'Pending', value: counts.pending, tone: 'muted' },
  ];
}

export function defectParts(defects: TeamQaDefectCounts): BarPart[] {
  return [
    { label: 'Blocker', value: defects.blocker, tone: 'danger' },
    { label: 'Major', value: defects.major, tone: 'warn' },
    { label: 'Minor', value: defects.minor, tone: 'running' },
    { label: 'Unrated', value: defects.unrated, tone: 'muted' },
  ];
}

export function partsTotal(parts: ReadonlyArray<BarPart>): number {
  return parts.reduce((sum, part) => sum + part.value, 0);
}

export function partsSummary(parts: ReadonlyArray<BarPart>): string {
  return parts
    .filter((part) => part.value > 0)
    .map((part) => `${part.label} ${part.value}`)
    .join(', ');
}

export function shortTime(iso: string, now?: number): string {
  const text = timeAgo(iso, now);
  return text === 'just now' ? 'now' : text.replace(' ago', '');
}

const VERIFY_LABELS: Readonly<Partial<Record<StageStatus, string>>> = {
  success: 'Verify passed',
  failure: 'Verify failed',
  running: 'Verify running',
  cancelled: 'Verify cancelled',
};

export function verifyStatusLabel(status: StageStatus): string {
  return VERIFY_LABELS[status] ?? 'Verify not run';
}

export function verifyTone(status: StageStatus): BarPart['tone'] {
  if (status === 'success') return 'ok';
  if (status === 'failure') return 'danger';
  if (status === 'running') return 'running';
  return 'muted';
}

export function testsLabel(tests: UatAutomationRow['tests']): string | null {
  if (!tests || tests.total === 0) return null;
  return `${tests.passed} of ${tests.total} tests passed`;
}

export function signedOffLine(
  row: Pick<ReadyForProductionRow, 'signedOffBy' | 'signedOffAt'>,
  now?: number,
): string {
  const by = row.signedOffBy ? ` by ${row.signedOffBy}` : '';
  const at = row.signedOffAt ? ` · ${timeAgo(row.signedOffAt, now)}` : '';
  return `Signed off${by}${at}`;
}

export function mergedLabel(
  row: Pick<ReadyForProductionRow, 'mergedRepositories' | 'totalRepositories'>,
): string {
  return `${row.mergedRepositories} of ${countLabel(row.totalRepositories, 'repository', 'repositories')} merged`;
}
