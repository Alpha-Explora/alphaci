import type { StageId, StageReport } from '@/shared/api/contracts';

import { checkLabel, checkTone, summarizeChecks } from '@/features/runs';

import { isFailedConclusion } from './github-conclusion';
import type { CommitHeadline } from './runs-by-commit';

const STAGE_NAMES: Record<StageId, string> = {
  access: 'Access',
  quality: 'Quality',
  package: 'Package',
  verify: 'Verify',
};

const STAGE_COVERAGE: Record<StageId, string> = {
  access: 'permissions & branch policy',
  quality: 'tests, lint & scans',
  package: 'build, deploy & promote',
  verify: 'post-deploy browser & API tests',
};

export function stageName(stage: StageId): string {
  return STAGE_NAMES[stage] ?? stage;
}

export function stageCoverage(stage: StageId): string {
  return STAGE_COVERAGE[stage] ?? '';
}

export interface CheckProgress {
  passed: number;
  counted: number;
  failed: number;
  running: number;
  skipped: number;
  share: number | null;
  label: string;
  notes: string[];
}

export function checkProgress(
  checks: readonly { conclusion: string }[] | undefined,
): CheckProgress | null {
  const summary = summarizeChecks(checks);
  if (!summary) return null;

  const counted = summary.total - summary.skipped;
  const notes: string[] = [];
  if (summary.running > 0) notes.push(`${summary.running} still running`);
  if (counted > 0 && summary.skipped > 0) {
    notes.push(`${summary.skipped} skipped`);
  }

  return {
    passed: summary.passed,
    counted,
    failed: summary.failed,
    running: summary.running,
    skipped: summary.skipped,
    share: counted > 0 ? Math.round((summary.passed / counted) * 100) : null,
    label:
      counted > 0
        ? `${summary.passed} / ${counted} passed`
        : `${summary.skipped} skipped`,
    notes,
  };
}

export type VerdictTone =
  'success' | 'danger' | 'warning' | 'running' | 'muted';

export type VerdictState =
  | 'passed'
  | 'passed-with-findings'
  | 'finishing'
  | 'failed-after-report'
  | 'failed'
  | 'running'
  | 'cancelled'
  | 'waiting'
  | 'not-run'
  | 'did-not-start';

export interface StageVerdict {
  state: VerdictState;
  label: string;
  tone: VerdictTone;
  reason: string | null;
}

export interface LiveRunState {
  status: string;
  conclusion: string | null;
}

function plural(count: number, one: string, many: string): string {
  return count === 1 ? one : many;
}

function culpritBefore(
  stage: StageReport,
  stages: readonly StageReport[],
): StageReport | undefined {
  const index = stages.findIndex(
    (candidate) => candidate.stage === stage.stage,
  );
  return stages
    .slice(0, Math.max(0, index))
    .find(
      (earlier) =>
        earlier.status === 'failure' ||
        earlier.status === 'cancelled' ||
        earlier.status === 'stalled',
    );
}

function stageBefore(
  stage: StageReport,
  stages: readonly StageReport[],
): StageReport | undefined {
  const index = stages.findIndex(
    (candidate) => candidate.stage === stage.stage,
  );
  return index > 0 ? stages[index - 1] : undefined;
}

function culpritVerb(status: StageReport['status']): string {
  if (status === 'failure') return 'failed';
  if (status === 'cancelled') return 'was cancelled';
  return 'did not start';
}

function checksNamed(
  stage: StageReport,
  tone: ReturnType<typeof checkTone>,
): string[] {
  return (stage.checks ?? [])
    .filter((check) => checkTone(check.conclusion) === tone)
    .map((check) => checkLabel(check.name));
}

function reconciledVerdict(
  running: readonly string[],
  liveRun: LiveRunState | null,
): StageVerdict | null {
  const names = running.join(', ');
  if (
    liveRun?.status === 'completed' &&
    isFailedConclusion(liveRun.conclusion)
  ) {
    const who = running.length > 0 ? names : 'A job in this run';
    return {
      state: 'failed-after-report',
      label: 'Failed after passing',
      tone: 'danger',
      reason: `${who} failed after the stage reported success. Its error is below.`,
    };
  }
  if (running.length === 0 || liveRun?.status === 'completed') return null;
  if (liveRun) {
    return {
      state: 'finishing',
      label: 'Finishing',
      tone: 'running',
      reason: `The stage passed. ${names} ${plural(running.length, 'is', 'are')} still running.`,
    };
  }
  return {
    state: 'passed-with-findings',
    label: 'Passed',
    tone: 'warning',
    reason: `${names} ${plural(running.length, 'was', 'were')} still running when the stage reported, so ${plural(running.length, 'its', 'their')} result is not known here.`,
  };
}

function findingsVerdict(stage: StageReport): StageVerdict | null {
  const failed = checksNamed(stage, 'failed');
  if (failed.length > 0) {
    return {
      state: 'passed-with-findings',
      label: 'Passed with warnings',
      tone: 'warning',
      reason: `${failed.join(', ')} failed, but ${plural(failed.length, 'it does', 'they do')} not block this branch.`,
    };
  }
  const warned = stage.friendlyMessages.find(
    (message) => message.severity === 'warning' || message.severity === 'error',
  );
  return warned
    ? {
        state: 'passed-with-findings',
        label: 'Passed with warnings',
        tone: 'warning',
        reason: warned.title,
      }
    : null;
}

const PASSED: StageVerdict = {
  state: 'passed',
  label: 'Passed',
  tone: 'success',
  reason: null,
};

function successVerdict(
  stage: StageReport,
  liveRun: LiveRunState | null,
): StageVerdict {
  return (
    reconciledVerdict(checksNamed(stage, 'running'), liveRun) ??
    findingsVerdict(stage) ??
    PASSED
  );
}

function blockedVerdict(
  stage: StageReport,
  stages: readonly StageReport[],
): StageVerdict {
  const culprit = culpritBefore(stage, stages);
  return {
    state: 'not-run',
    label: 'Not run',
    tone: 'muted',
    reason: culprit
      ? `Not run because ${stageName(culprit.stage)} ${culpritVerb(culprit.status)}.`
      : 'Not run because an earlier stage did not pass.',
  };
}

function stalledVerdict(
  stage: StageReport,
  stages: readonly StageReport[],
): StageVerdict {
  const before = stageBefore(stage, stages);
  const name = stageName(stage.stage);
  return {
    state: 'did-not-start',
    label: 'Did not start',
    tone: 'warning',
    reason:
      before?.status === 'success'
        ? `${stageName(before.stage)} passed, but ${name} never started.`
        : `${name} never started.`,
  };
}

function waitingVerdict(
  stage: StageReport,
  stages: readonly StageReport[],
): StageVerdict {
  const before = stageBefore(stage, stages);
  return {
    state: 'waiting',
    label: 'Waiting',
    tone: 'muted',
    reason: before ? `Starts when ${stageName(before.stage)} finishes.` : null,
  };
}

const FIXED_VERDICTS: Partial<Record<StageReport['status'], StageVerdict>> = {
  failure: { state: 'failed', label: 'Failed', tone: 'danger', reason: null },
  running: {
    state: 'running',
    label: 'Running',
    tone: 'running',
    reason: null,
  },
  cancelled: {
    state: 'cancelled',
    label: 'Cancelled',
    tone: 'muted',
    reason: 'The run was cancelled before it finished.',
  },
};

export function stageVerdict(
  stage: StageReport,
  stages: readonly StageReport[],
  liveRun: LiveRunState | null = null,
): StageVerdict {
  const fixed = FIXED_VERDICTS[stage.status];
  if (fixed) return fixed;
  if (stage.status === 'success') return successVerdict(stage, liveRun);
  if (stage.status === 'blocked') return blockedVerdict(stage, stages);
  if (stage.status === 'stalled') return stalledVerdict(stage, stages);
  return waitingVerdict(stage, stages);
}

export function defaultOpenStage(
  entries: readonly { stage: { stage: StageId }; verdict: StageVerdict }[],
): StageId | null {
  const danger = entries.find((entry) => entry.verdict.tone === 'danger');
  if (danger) return danger.stage.stage;
  const warning = entries.find((entry) => entry.verdict.tone === 'warning');
  return warning?.stage.stage ?? null;
}

export interface TitledRun {
  event: string;
  displayTitle: string;
  createdAt: string;
}

const BRANCH_PREFIX = /^[^\s·]+ · /;
const BARE_SHA = /^[0-9a-f]{7,40}$/i;

export function commitTitle(runs: readonly TitledRun[]): string | null {
  const direct = [...runs]
    .filter((run) => run.event === 'push' || run.event === 'pull_request')
    .sort(
      (left, right) => Date.parse(left.createdAt) - Date.parse(right.createdAt),
    )[0];
  const source = direct ?? runs[0];
  if (!source) return null;

  const title = (
    direct
      ? source.displayTitle
      : source.displayTitle.replace(BRANCH_PREFIX, '')
  ).trim();
  if (title === '' || BARE_SHA.test(title)) return null;
  return title;
}

export function distinctCommitTitles(
  commits: readonly { commitSha: string; runs: readonly TitledRun[] }[],
): Map<string, string | null> {
  const titles = commits.map(
    (commit) => [commit.commitSha, commitTitle(commit.runs)] as const,
  );
  const uses = new Map<string, number>();
  for (const [, title] of titles) {
    if (title) uses.set(title, (uses.get(title) ?? 0) + 1);
  }
  return new Map(
    titles.map(([sha, title]) => [
      sha,
      title && uses.get(title) === 1 ? title : null,
    ]),
  );
}

const HEADLINE_TONES: Record<CommitHeadline['tone'], VerdictTone> = {
  success: 'success',
  failure: 'danger',
  running: 'running',
  neutral: 'muted',
  warning: 'warning',
};

export function headlineTone(tone: CommitHeadline['tone']): VerdictTone {
  return HEADLINE_TONES[tone];
}

const HEADLINE_LABELS: Record<string, string> = {
  success: 'Passed',
  failure: 'Failed',
  running: 'Running',
  in_progress: 'Running',
  cancelled: 'Cancelled',
  partial: 'Partial',
  attention: 'Needs attention',
  timed_out: 'Timed out',
  startup_failure: 'Rejected',
  skipped: 'Skipped',
  queued: 'Queued',
  waiting: 'Waiting',
  completed: 'Completed',
};

export function headlineChipLabel(label: string): string {
  const known = HEADLINE_LABELS[label];
  if (known) return known;
  const spaced = label.replace(/_/g, ' ');
  return spaced.charAt(0).toUpperCase() + spaced.slice(1);
}

export interface LabelledRun {
  id: number;
  name: string;
  displayTitle: string;
  runNumber: number;
}

export function workflowRunLabel(
  run: LabelledRun,
  stages: readonly StageReport[],
): string {
  const stage = stages.find((candidate) => candidate.runId === run.id);
  if (stage) return `${stageName(stage.stage)} workflow`;
  if (run.name && run.name !== run.displayTitle) return run.name;
  return `Workflow run #${String(run.runNumber)}`;
}

export function runEventLabel(event: string): string {
  if (event === 'workflow_run') return 'chained';
  if (event === 'workflow_dispatch') return 'manual';
  if (event === 'pull_request') return 'pull request';
  return event.replace(/_/g, ' ');
}

export function runDuration(run: {
  status: string;
  createdAt: string;
  updatedAt: string;
}): string | null {
  if (run.status !== 'completed') return null;
  const ms = Date.parse(run.updatedAt) - Date.parse(run.createdAt);
  if (!Number.isFinite(ms) || ms < 0) return null;
  const seconds = Math.round(ms / 1000);
  if (seconds < 60) return `${seconds}s`;
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m ${seconds % 60}s`;
  return `${Math.floor(minutes / 60)}h ${minutes % 60}m`;
}

export interface StageEntry {
  stage: StageReport;
  verdict: StageVerdict;
}

export function stageEntries(
  stages: readonly StageReport[],
  runs: readonly ({ id: number } & LiveRunState)[],
): StageEntry[] {
  return stages.map((stage) => {
    const live = runs.find((run) => run.id === stage.runId);
    return {
      stage,
      verdict: stageVerdict(
        stage,
        stages,
        live ? { status: live.status, conclusion: live.conclusion } : null,
      ),
    };
  });
}

export function showsVerdictReason(entry: StageEntry): boolean {
  if (!entry.verdict.reason) return false;
  const explained = entry.stage.friendlyMessages.length > 0;
  switch (entry.verdict.state) {
    case 'failed':
    case 'cancelled':
    case 'not-run':
    case 'did-not-start':
    case 'waiting':
      return !explained;
    case 'passed-with-findings':
      return !explained;
    default:
      return true;
  }
}

export function loadsFailureLog(entry: StageEntry): boolean {
  if (entry.stage.status === 'failure' || entry.stage.status === 'cancelled')
    return true;
  return entry.verdict.state === 'failed-after-report';
}

export function githubStatusChip(
  status: string,
  conclusion: string | null,
): { tone: VerdictTone; label: string } {
  if (status !== 'completed') {
    return {
      tone: status === 'queued' || status === 'waiting' ? 'muted' : 'running',
      label: headlineChipLabel(status),
    };
  }
  const tone: VerdictTone =
    conclusion === 'success'
      ? 'success'
      : isFailedConclusion(conclusion)
        ? 'danger'
        : 'muted';
  return { tone, label: headlineChipLabel(conclusion ?? 'completed') };
}
