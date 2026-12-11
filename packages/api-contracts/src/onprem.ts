/**
 * On-prem hosting: how an environment on a customer's machine is reached,
 * what the machine last reported about it, and the TLS certificates a
 * workspace uploads for its own addresses.
 */

/**
 * The certificate a bound address serves. `acme`: the machine obtains a
 * public certificate itself (needs public DNS and inbound 80 and 443).
 * `certificate`: one the workspace uploaded. `internal`: the machine's
 * private CA, for test environments; refused for production.
 */
export type OnpremBindingTls =
  | { kind: 'acme' }
  | { kind: 'internal' }
  | { kind: 'certificate'; certificateId: string };

/** An IIS-style binding: the customer's own hostname, served on port 443. */
export interface OnpremAddressBinding {
  /** Lowercase DNS name, for example `orders.acme.local`. */
  hostname: string;
  /** The machine's local IP to listen on; null listens on every address. */
  listenAddress: string | null;
  tls: OnpremBindingTls;
}

/**
 * How users reach an environment. `tunnel` has the machine create an HTTPS
 * address, which the machine reports. `bound` serves the customer's own
 * hostname, and the server derives publicUrl from it. A client sends
 * publicUrl as null for both.
 */
export type OnpremAssignmentIngress =
  | { mode: 'direct' | 'configured' | 'tunnel'; publicUrl: string | null }
  | {
      mode: 'bound';
      publicUrl: string | null;
      binding: OnpremAddressBinding;
    };

/** A stored assignment: AlphaCI allocated every host port on the machine. */
export interface OnpremAssignmentConfig {
  ports: Array<{
    slot: 'frontend' | 'backend';
    hostPort: number;
    containerPort: number;
  }>;
  health: Array<{ slot: 'frontend' | 'backend'; path: string | null }>;
  ingress: OnpremAssignmentIngress;
}

/**
 * What a client asks for. The server chooses host ports; a `hostPort` an
 * older client still sends is ignored.
 */
export interface OnpremAssignmentRequestConfig {
  ports: Array<{
    slot: 'frontend' | 'backend';
    containerPort: number;
    hostPort?: number;
  }>;
  health: OnpremAssignmentConfig['health'];
  ingress: OnpremAssignmentIngress;
}

/** The machine's latest state for a bound address. */
export type OnpremBindingStatus =
  'starting' | 'running' | 'unavailable' | 'failed';

/**
 * The machine's report on a bound address: `waiting` until a fresh report
 * arrives. Null on an assignment that is not bound.
 */
export interface BindingReport {
  status: OnpremBindingStatus | 'waiting';
  /** One plain sentence for the user. */
  message: string;
  reportedAt: string | null;
}

/** The machine's latest state for a tunnel-mode assignment. */
export type OnpremTunnelStatus =
  'starting' | 'running' | 'unavailable' | 'failed';

/** The machine's report on its tunnel: `waiting` until a fresh report arrives. */
export interface TunnelReport {
  status: OnpremTunnelStatus | 'waiting';
  /** The reported HTTPS address, only while its report is fresh. */
  publicUrl: string | null;
  /** One plain sentence for the user. */
  message: string;
  reportedAt: string | null;
}

/** A workspace's uploaded TLS certificate. The private key never leaves the server. */
export interface OnpremCertificate {
  id: string;
  name: string;
  /** Names the certificate covers, wildcards included (`*.acme.local`). */
  hostnames: string[];
  issuer: string;
  notBefore: string;
  notAfter: string;
  sha256: string;
  createdAt: string;
  /** Active assignments whose bound address serves it. */
  inUse: number;
}
