/*
 * The assignment, ingress, binding and report shapes are HTTP wire types,
 * defined once in @alphaci/api-contracts, which the web app imports too. The
 * API keeps its own names for them.
 */
import type { OnpremAssignmentRequestConfig as AssignmentRequestConfig } from '@alphaci/api-contracts';

export type {
  OnpremAddressBinding as AddressBinding,
  OnpremAssignmentConfig as AssignmentConfig,
  OnpremAssignmentIngress as AssignmentIngress,
  OnpremAssignmentRequestConfig as AssignmentRequestConfig,
  OnpremBindingStatus as BindingStatus,
  OnpremBindingTls as BindingTls,
  OnpremTunnelStatus as TunnelStatus,
  BindingReport,
  TunnelReport,
} from '@alphaci/api-contracts';

export interface OnpremAssignmentPort {
  /** Deny before provisioning side effects when managed-host delivery is absent. */
  assertAvailable(): void;
  /** `machineId` omitted: the workspace's only healthy machine is used. */
  assignProvisionedEnvironment(
    projectId: string,
    environmentId: string,
    userId: string,
    input: {
      machineId?: string;
      requestId: string;
      config: AssignmentRequestConfig;
    },
  ): Promise<{ assignmentId: string }>;
  /**
   * Assign an on-prem environment nobody configured to the workspace's only
   * healthy machine with default ports and health checks. Returns null when
   * that is not possible without a person's choice; never throws for that.
   */
  ensureAutomaticAssignment(
    projectId: string,
    environmentId: string,
    userId: string,
  ): Promise<{ assignmentId: string } | null>;
  /**
   * The address users reach an on-prem environment at: the machine's reported
   * tunnel address or the configured public URL. Null when there is none yet.
   */
  publicAddress(
    projectId: string,
    environmentId: string,
    slot: string,
  ): Promise<string | null>;
  /**
   * The address of the newest live host serving any of these environments:
   * its configured public URL, else a running tunnel's. Unlike publicAddress
   * it is not tied to a slot or to the release flag: an environment
   * pipeline's verify stage tests whatever the host serves. Null when no host
   * has an address yet.
   */
  environmentAddress(
    projectId: string,
    environmentIds: readonly string[],
  ): Promise<string | null>;
}
export const ONPREM_ASSIGNMENT = Symbol('OnpremAssignmentPort');
