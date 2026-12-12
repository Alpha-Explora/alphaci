export type OnpremBindingTls =
  | { kind: 'acme' }
  | { kind: 'internal' }
  | { kind: 'certificate'; certificateId: string };

export interface OnpremAddressBinding {
  hostname: string;
  listenAddress: string | null;
  tls: OnpremBindingTls;
}

export type OnpremAssignmentIngress =
  | { mode: 'direct' | 'configured' | 'tunnel'; publicUrl: string | null }
  | {
      mode: 'bound';
      publicUrl: string | null;
      binding: OnpremAddressBinding;
    };

export interface OnpremAssignmentConfig {
  ports: Array<{
    slot: 'frontend' | 'backend';
    hostPort: number;
    containerPort: number;
  }>;
  health: Array<{ slot: 'frontend' | 'backend'; path: string | null }>;
  ingress: OnpremAssignmentIngress;
}

export interface OnpremAssignmentRequestConfig {
  ports: Array<{
    slot: 'frontend' | 'backend';
    containerPort: number;
    hostPort?: number;
  }>;
  health: OnpremAssignmentConfig['health'];
  ingress: OnpremAssignmentIngress;
}

export type OnpremBindingStatus =
  'starting' | 'running' | 'unavailable' | 'failed';

export interface BindingReport {
  status: OnpremBindingStatus | 'waiting';
  message: string;
  reportedAt: string | null;
}

export type OnpremTunnelStatus =
  'starting' | 'running' | 'unavailable' | 'failed';

export interface TunnelReport {
  status: OnpremTunnelStatus | 'waiting';
  publicUrl: string | null;
  message: string;
  reportedAt: string | null;
}

export interface LegacyOnpremHost {
  id: string;
  name: string;
  tokenPrefix: string;
  projectId: string;
  repoFullName: string | null;
  environmentId: string;
  environmentSlug: string | null;
  createdAt: string;
}

export interface OnpremCertificate {
  id: string;
  name: string;
  hostnames: string[];
  issuer: string;
  notBefore: string;
  notAfter: string;
  sha256: string;
  createdAt: string;
  inUse: number;
}
