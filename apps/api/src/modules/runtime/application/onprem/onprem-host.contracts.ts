import type { ReadinessCheck } from './onprem-readiness.service';
import type { TunnelReportInput } from '../../domain/onprem-tunnel';
import type { BindingReportInput } from '../../domain/onprem-binding';

export interface MachineSummary {
  id: string;
  workspaceId: string;
  name: string;
  platform: 'windows' | 'ubuntu';
  agentVersion: string | null;
  lastSeenAt: string | null;
  status:
    | 'enrollment_pending'
    | 'connected'
    | 'prerequisites_failed'
    | 'offline'
    | 'revoked';
  checks: ReadinessCheck[];
}
export interface EnrollmentInput {
  name: string;
  platform: 'windows' | 'ubuntu';
  requestId: string;
  replacesMachineId?: string;
}
export interface MachineCheckIn {
  agentVersion: string;
  checks: ReadinessCheck[];
}
export interface MachineHeartbeatInput extends MachineCheckIn {
  tunnels?: unknown[];
  bindings?: unknown[];
}
export interface MachineHeartbeat extends MachineCheckIn {
  tunnels?: TunnelReportInput[];
  bindings?: BindingReportInput[];
}
export interface TunnelBinding {
  assignmentId: string;
  projectId: string;
  environmentId: string;
  hostPort: number;
}
export interface AddressBindingOrder {
  assignmentId: string;
  projectId: string;
  environmentId: string;
  hostPort: number;
  hostname: string;
  listenAddress: string | null;
  tls:
    | { kind: 'acme' }
    | { kind: 'internal' }
    | { kind: 'certificate'; certificateId: string; sha256: string };
}
export interface HeartbeatReply {
  ports: number[];
  tunnels: TunnelBinding[];
  bindings: AddressBindingOrder[];
}
export interface MachineCertificate {
  id: string;
  sha256: string;
  certificatePem: string;
  privateKeyPem: string;
}
export interface InstallerRelease {
  version: string;
  url: string;
  sha256: string;
}
export interface EnrollmentReceipt {
  apiUrl: string;
  id: string;
  code: string;
  expiresAt: string;
  replacesMachineId: string | null;
  installer: InstallerRelease;
}
export interface EnrollmentResult {
  machine: MachineSummary;
  credential: string;
  apiUrl: string;
  trustKeys: Record<string, string>;
}
