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
  assertAvailable(): void;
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
  ensureAutomaticAssignment(
    projectId: string,
    environmentId: string,
    userId: string,
  ): Promise<{ assignmentId: string } | null>;
  publicAddress(
    projectId: string,
    environmentId: string,
    slot: string,
  ): Promise<string | null>;
  environmentAddress(
    projectId: string,
    environmentIds: readonly string[],
  ): Promise<string | null>;
}
export const ONPREM_ASSIGNMENT = Symbol('OnpremAssignmentPort');
