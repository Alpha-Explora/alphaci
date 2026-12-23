import type { FriendlyMessage } from '@/shared/api/contracts';
import { stripAnsi } from '@/shared/ui/strip-ansi';

import type {
  RunOverallStatus,
  StageStatus,
  MessageSeverity,
  StageId,
} from './runs-types';

export function plainFriendlyMessage(
  message: FriendlyMessage,
): FriendlyMessage {
  return {
    ...message,
    title: stripAnsi(message.title),
    detail: stripAnsi(message.detail),
    hint: stripAnsi(message.hint),
    items: message.items?.map((item) => ({
      label: stripAnsi(item.label),
      ...(item.sub === undefined ? {} : { sub: stripAnsi(item.sub) }),
    })),
  };
}

export interface StatusColors {
  ring: string;
  glow: string;
  bg: string;
  text: string;
  label: string;
}

export function runStatusColors(status: RunOverallStatus): StatusColors {
  switch (status) {
    case 'success':
      return {
        ring: 'var(--success)',
        glow: 'rgba(52,211,153,0.35)',
        bg: 'rgba(52,211,153,0.12)',
        text: 'var(--success)',
        label: 'Passed',
      };
    case 'failure':
      return {
        ring: 'var(--danger)',
        glow: 'color-mix(in srgb, var(--tint-danger) 35%, transparent)',
        bg: 'color-mix(in srgb, var(--tint-danger) 12%, transparent)',
        text: 'var(--danger)',
        label: 'Failed',
      };
    case 'running':
      return {
        ring: 'var(--accent-steel)',
        glow: 'var(--accent-steel-glow)',
        bg: 'var(--accent-steel-light)',
        text: 'var(--accent-steel)',
        label: 'Running',
      };
    case 'partial':
      return {
        ring: 'var(--accent-amber)',
        glow: 'color-mix(in srgb, var(--warning) 30%, transparent)',
        bg: 'var(--accent-amber-light)',
        text: 'var(--accent-amber)',
        label: 'Partial',
      };
    case 'cancelled':
      return {
        ring: 'var(--text-muted)',
        glow: 'color-mix(in srgb, var(--tint-line) 20%, transparent)',
        bg: 'color-mix(in srgb, var(--tint-line) 10%, transparent)',
        text: 'var(--text-muted)',
        label: 'Cancelled',
      };
  }
}

export interface StageColors {
  ring: string;
  glow: string;
  bg: string;
  iconColor: string;
}

export function stageStatusColors(status: StageStatus): StageColors {
  switch (status) {
    case 'success':
      return {
        ring: 'var(--success)',
        glow: 'rgba(52,211,153,0.4)',
        bg: 'rgba(52,211,153,0.1)',
        iconColor: 'var(--success)',
      };
    case 'failure':
      return {
        ring: 'var(--danger)',
        glow: 'color-mix(in srgb, var(--tint-danger) 40%, transparent)',
        bg: 'color-mix(in srgb, var(--tint-danger) 10%, transparent)',
        iconColor: 'var(--danger)',
      };
    case 'running':
      return {
        ring: 'var(--accent-steel)',
        glow: 'var(--accent-steel-glow)',
        bg: 'var(--accent-steel-light)',
        iconColor: 'var(--accent-steel)',
      };
    case 'cancelled':
      return {
        ring: 'var(--text-muted)',
        glow: 'color-mix(in srgb, var(--tint-line) 20%, transparent)',
        bg: 'color-mix(in srgb, var(--tint-line) 8%, transparent)',
        iconColor: 'var(--text-muted)',
      };
    case 'pending':
      return {
        ring: 'var(--border-strong)',
        glow: 'transparent',
        bg: 'rgba(255,255,255,0.04)',
        iconColor: 'var(--text-muted)',
      };
    case 'stalled':
      return {
        ring: 'var(--danger)',
        glow: 'color-mix(in srgb, var(--tint-danger) 40%, transparent)',
        bg: 'color-mix(in srgb, var(--tint-danger) 10%, transparent)',
        iconColor: 'var(--danger)',
      };
    case 'blocked':
    case 'not_applicable':
      return {
        ring: 'var(--border-strong)',
        glow: 'transparent',
        bg: 'rgba(255,255,255,0.02)',
        iconColor: 'var(--text-muted)',
      };
  }
}

export interface SeverityColors {
  border: string;
  bg: string;
  icon: string;
  label: string;
}

export function severityColors(severity: MessageSeverity): SeverityColors {
  switch (severity) {
    case 'error':
      return {
        border: 'var(--danger)',
        bg: 'color-mix(in srgb, var(--tint-danger) 6%, transparent)',
        icon: 'var(--danger)',
        label: 'Error',
      };
    case 'warning':
      return {
        border: 'var(--accent-amber)',
        bg: 'color-mix(in srgb, var(--warning) 6%, transparent)',
        icon: 'var(--accent-amber)',
        label: 'Warning',
      };
    case 'info':
      return {
        border: 'var(--accent-steel)',
        bg: 'color-mix(in srgb, var(--accent-steel) 6%, transparent)',
        icon: 'var(--accent-steel)',
        label: 'Info',
      };
    case 'success':
      return {
        border: 'var(--success)',
        bg: 'rgba(52,211,153,0.06)',
        icon: 'var(--success)',
        label: 'Success',
      };
  }
}

export function relativeTime(isoString: string): string {
  const now = Date.now();
  const then = new Date(isoString).getTime();
  const diffMs = now - then;

  if (diffMs < 0) return 'just now';

  const seconds = Math.floor(diffMs / 1000);
  if (seconds < 60) return 'just now';

  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m ago`;

  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;

  const days = Math.floor(hours / 24);
  if (days < 30) return `${days}d ago`;

  const months = Math.floor(days / 30);
  if (months < 12) return `${months}mo ago`;

  const years = Math.floor(months / 12);
  return `${years}y ago`;
}

export function shortSha(sha: string): string {
  return sha.slice(0, 7);
}

export function stageLabel(stage: StageId): string {
  switch (stage) {
    case 'access':
      return 'Access';
    case 'quality':
      return 'Quality';
    case 'package':
      return 'Package';
    case 'verify':
      return 'Verify';
  }
}

export type CheckTone = 'passed' | 'failed' | 'skipped' | 'running';

export function checkTone(conclusion: string): CheckTone {
  switch (conclusion) {
    case 'success':
      return 'passed';
    case 'failure':
    case 'timed_out':
    case 'startup_failure':
    case 'action_required':
      return 'failed';
    case 'running':
    case 'in_progress':
    case 'queued':
      return 'running';
    default:
      return 'skipped';
  }
}

export function checkLabel(name: string): string {
  const known: Record<string, string> = {
    'validate-access': 'Access check',
    'branch-policy': 'Branch policy',
    'dotnet-tests': 'Unit tests & coverage',
    'backend-tests': 'Unit tests & coverage',
    'frontend-tests': 'Unit tests & coverage',
    lint: 'Format & style',
    typecheck: 'Static analysis',
    security: 'Dependency audit',
    secrets: 'Secret scan',
    licenses: 'Licence scan',
    sbom: 'SBOM export',
    sonar: 'Code quality & SAST',
    build: 'Build & publish',
  };

  return (
    known[name] ??
    name.replace(/[-_]/g, ' ').replace(/^./, (c) => c.toUpperCase())
  );
}

export interface CheckSummary {
  passed: number;
  failed: number;
  skipped: number;
  running: number;
  total: number;
}

export function summarizeChecks(
  checks: readonly { conclusion: string }[] | undefined,
): CheckSummary | null {
  if (checks === undefined || checks.length === 0) {
    return null;
  }

  const count = (tone: CheckTone) =>
    checks.filter((check) => checkTone(check.conclusion) === tone).length;

  return {
    passed: count('passed'),
    failed: count('failed'),
    skipped: count('skipped'),
    running: count('running'),
    total: checks.length,
  };
}

export function checkSummaryLabel(summary: CheckSummary): string {
  if (summary.passed === summary.total) {
    return `${summary.passed} of ${summary.total} checks passed`;
  }

  const parts: string[] = [];
  if (summary.failed > 0) parts.push(`${summary.failed} failed`);
  if (summary.running > 0) parts.push(`${summary.running} running`);
  if (summary.passed > 0) parts.push(`${summary.passed} passed`);
  if (summary.skipped > 0) parts.push(`${summary.skipped} skipped`);

  return parts.length > 0 ? parts.join(', ') : `${summary.total} checks`;
}

export function formatFailedJobs(rawLogs: string): string {
  const lines = rawLogs
    .split(/\r?\n/)
    .map((line) => line.replace(/^Failed GitHub Actions job:\s*/i, '').trim())
    .filter((line) => line.length > 0);

  return lines.length > 0 ? lines.join('\n') : rawLogs;
}
