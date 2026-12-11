import type {
  AssignmentIngress,
  TunnelReport,
  TunnelStatus,
} from '#kernel/ports/onprem-assignment.port';

export const TUNNEL_REPORT_WINDOW = `90 seconds`;

export const QUICK_TUNNEL_ADDRESS =
  /^https:\/\/[a-z0-9]+(?:-[a-z0-9]+)+\.trycloudflare\.com$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const STATUSES: readonly TunnelStatus[] = [
  'starting',
  'running',
  'unavailable',
  'failed',
];
const MAX_MESSAGE = 300;

export const WAITING_FOR_TUNNEL =
  'Waiting for the machine to report its address.';
export const REJECTED_TUNNEL_ADDRESS =
  'The machine reported an address that is not an AlphaCI quick-tunnel address, so it was not recorded.';
export const UNKNOWN_TUNNEL_STATE =
  'The machine reported a tunnel state that AlphaCI does not recognize.';
export const RUNNING_WITHOUT_ADDRESS =
  'The machine reported a running tunnel without its address, so it was not recorded.';

export interface TunnelReportInput {
  assignmentId: string;
  status: TunnelStatus;
  message: string;
  publicUrl: string | null;
}

export interface TunnelReportRow {
  status: TunnelStatus | null;
  url: string | null;
  message: string | null;
  reportedAt: Date | null;
  fresh: boolean;
}

export function tunnelReport(row: TunnelReportRow): TunnelReport {
  const reportedAt = row.reportedAt?.toISOString() ?? null;
  if (!row.status || !row.fresh)
    return {
      status: 'waiting',
      publicUrl: null,
      message: WAITING_FOR_TUNNEL,
      reportedAt,
    };
  return {
    status: row.status,
    publicUrl: row.status === 'running' ? row.url : null,
    message: row.message || WAITING_FOR_TUNNEL,
    reportedAt,
  };
}

export function parseTunnelReport(entry: unknown): TunnelReportInput | null {
  if (!entry || typeof entry !== 'object') return null;
  const value = entry as Record<string, unknown>;
  const assignmentId = value['assignmentId'];
  if (typeof assignmentId !== 'string' || !UUID.test(assignmentId)) return null;
  const message =
    typeof value['message'] === 'string'
      ? value['message']
          .split(String.fromCharCode(0))
          .join('')
          .slice(0, MAX_MESSAGE)
      : '';
  const rejected = (reason: string): TunnelReportInput => ({
    assignmentId,
    status: 'failed',
    message: reason,
    publicUrl: null,
  });
  const status = value['status'];
  if (typeof status !== 'string' || !STATUSES.includes(status as TunnelStatus))
    return rejected(UNKNOWN_TUNNEL_STATE);
  const url = value['publicUrl'];
  if (
    url !== null &&
    (typeof url !== 'string' || !QUICK_TUNNEL_ADDRESS.test(url))
  )
    return rejected(REJECTED_TUNNEL_ADDRESS);
  if (status === 'running' && url === null)
    return rejected(RUNNING_WITHOUT_ADDRESS);
  if (status !== 'running' && url !== null)
    return rejected(REJECTED_TUNNEL_ADDRESS);
  return {
    assignmentId,
    status: status as TunnelStatus,
    message,
    publicUrl: url,
  };
}

export function servedSlot(
  ports: ReadonlyArray<{ slot: string; hostPort: number }>,
): string | null {
  return (
    (ports.find((item) => item.slot === 'frontend') ?? ports[0])?.slot ?? null
  );
}

export function effectivePublicAddress(
  ingress: AssignmentIngress,
  tunnel: TunnelReport | null,
): string | null {
  if (ingress.mode === 'tunnel') return tunnel?.publicUrl ?? null;
  return ingress.mode === 'configured' || ingress.mode === 'bound'
    ? ingress.publicUrl
    : null;
}

export function tunnelPort(
  ports: ReadonlyArray<{ slot: string; hostPort: number }>,
): number | null {
  const slot = servedSlot(ports);
  return ports.find((item) => item.slot === slot)?.hostPort ?? null;
}

export function tunnelReady(row: TunnelReportRow): boolean {
  return row.status === 'running' && row.url !== null && row.fresh;
}

export const TUNNEL_AGENT_VERSION = '0.3.0';
export const UPDATE_AGENT_MESSAGE =
  'Update the agent on this machine to use automatic HTTPS.';

export function agentSupportsTunnels(version: string | null): boolean {
  return agentAtLeast(version, TUNNEL_AGENT_VERSION);
}

export function agentAtLeast(version: string | null, minimum: string): boolean {
  if (!version) return false;
  const have = version.split('.').map((part) => Number(part));
  if (
    have.length !== 3 ||
    have.some((part) => !Number.isInteger(part) || part < 0)
  )
    return false;
  const required = minimum.split('.').map((part) => Number(part));
  for (let index = 0; index < required.length; index++) {
    const reported = have[index] ?? 0;
    const wanted = required[index] ?? 0;
    if (reported !== wanted) return reported > wanted;
  }
  return true;
}

export function ingressReadiness(
  ingress: AssignmentIngress,
  tunnel: TunnelReport | null,
  production: boolean,
  agentVersion: string | null,
): { status: 'passed' | 'failed' | 'unverified'; message: string } {
  if (ingress.mode === 'tunnel') {
    if (tunnel?.publicUrl)
      return {
        status: 'unverified',
        message: `Automatic HTTPS address reported by the machine: ${tunnel.publicUrl}. Open it from a client device to confirm it reaches the application.`,
      };
    if (!production)
      return {
        status: 'failed',
        message: agentSupportsTunnels(agentVersion)
          ? (tunnel?.message ?? WAITING_FOR_TUNNEL)
          : UPDATE_AGENT_MESSAGE,
      };
    const detail = !agentSupportsTunnels(agentVersion)
      ? UPDATE_AGENT_MESSAGE
      : tunnel && tunnel.status !== 'waiting'
        ? tunnel.message
        : 'Production is not deployed until the machine reports one.';
    return {
      status: 'failed',
      message: `Waiting for the HTTPS address. ${detail}`,
    };
  }
  if (production)
    return ingress.mode === 'configured' &&
      ingress.publicUrl?.startsWith('https://')
      ? {
          status: 'unverified',
          message: 'Verify the configured HTTPS ingress from a client device.',
        }
      : {
          status: 'failed',
          message:
            'Production needs an HTTPS address: a configured HTTPS ingress URL or the automatic HTTPS address.',
        };
  return {
    status: 'unverified',
    message:
      'Verify access through the configured host ports from a client device.',
  };
}
