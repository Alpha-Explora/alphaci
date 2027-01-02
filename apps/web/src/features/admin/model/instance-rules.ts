import type { Instance, InstanceOutage, InstanceState } from './admin-types';

export interface InstanceStateText {
  label: string;
  tone: 'success' | 'amber' | 'danger' | 'muted';
  about: string | null;
}

export const INSTANCE_STATE: Record<InstanceState, InstanceStateText> = {
  working: { label: 'Working', tone: 'success', about: null },
  problem: {
    label: 'Has a problem',
    tone: 'amber',
    about: 'It answers, but it reports a problem, such as its database.',
  },
  not_answering: {
    label: 'Not answering',
    tone: 'danger',
    about: 'It may be off, or the network between the servers may be down.',
  },
  unchecked: { label: 'Not checked', tone: 'muted', about: null },
};

const ORDER: Record<InstanceState, number> = {
  not_answering: 0,
  problem: 1,
  unchecked: 2,
  working: 3,
};

export function problemsFirst(instances: readonly Instance[]): Instance[] {
  return [...instances].sort((a, b) => ORDER[a.state] - ORDER[b.state]);
}

export function instancesSummary(instances: readonly Instance[]): string {
  if (instances.length === 0) return 'Instances';
  const working = instances.filter(({ state }) => state === 'working').length;
  return `${String(working)} of ${String(instances.length)} working`;
}

const UNITS = [
  ['day', 24 * 60],
  ['hour', 60],
  ['minute', 1],
] as const;

export function duration(from: string, to: Date | string): string {
  const minutes = Math.floor(
    (new Date(to).getTime() - new Date(from).getTime()) / 60_000,
  );
  for (const [unit, size] of UNITS) {
    const count = Math.floor(minutes / size);
    if (count >= 1) return `${String(count)} ${unit}${count === 1 ? '' : 's'}`;
  }
  return 'less than a minute';
}

export function outageText(outage: InstanceOutage, now: Date): string {
  const label = INSTANCE_STATE[outage.state].label;
  return outage.endedAt
    ? `${label} for ${duration(outage.startedAt, outage.endedAt)}`
    : `${label} for ${duration(outage.startedAt, now)} so far`;
}

export function versionText(version: string): string {
  return /^[\da-f]{40}$/.test(version) ? version.slice(0, 7) : version;
}
