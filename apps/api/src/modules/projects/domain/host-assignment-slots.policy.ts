import type { AssignmentRequestConfig } from '#kernel/ports/onprem-assignment.port';

export function assignmentConfigForSlot(
  config: AssignmentRequestConfig,
  slot: 'backend' | 'frontend',
): AssignmentRequestConfig {
  return {
    ...config,
    ports: (config.ports ?? []).filter((port) => port?.slot === slot),
    health: (config.health ?? []).filter((health) => health?.slot === slot),
  };
}
