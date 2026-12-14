import type { EnvironmentDraft } from './project-environments-rules';

export function setupHostAssignmentProblems(
  environments: readonly EnvironmentDraft[],
): (string | null)[] {
  return environments.map(assignmentProblem);
}

export function setupHostAssignmentsProblem(
  environments: readonly EnvironmentDraft[],
): string | null {
  return (
    setupHostAssignmentProblems(environments).find(
      (problem) => problem !== null,
    ) ?? null
  );
}

function assignmentProblem(environment: EnvironmentDraft): string | null {
  const binding = environment.hostAssignment;
  if (!binding) return null;
  if (environment.runsOn !== 'onprem')
    return 'Assign machines only to on-prem environments.';
  if (
    binding.config.ports.some(
      (port) =>
        !Number.isInteger(port.containerPort) ||
        port.containerPort < 1 ||
        port.containerPort > 65535,
    )
  )
    return 'Use whole container port numbers from 1 to 65535.';
  if (
    binding.config.health.some(
      (item) => !item.path?.startsWith('/') || item.path.startsWith('//'),
    )
  )
    return 'Enter an application health path, or choose Assign later.';
  return productionIngressProblem(environment);
}

function productionIngressProblem(environment: EnvironmentDraft) {
  const binding = environment.hostAssignment;
  if (environment.role !== 'production' || !binding) return null;
  const { mode, publicUrl } = binding.config.ingress;
  if (mode === 'tunnel' || mode === 'bound') return null;
  if (mode === 'configured' && publicUrl?.startsWith('https://')) return null;
  return 'Add an HTTPS URL or choose the automatic HTTPS address for Production, or choose Assign later.';
}

export type HostSlot = 'frontend' | 'backend';

type HostAssignment = NonNullable<EnvironmentDraft['hostAssignment']>;
type HostAssignmentConfig = HostAssignment['config'];

export interface SlotRuntime {
  containerPort: number;
  healthPath: string;
}

export type SlotRuntimes = Partial<Record<HostSlot, SlotRuntime>>;

function fallbackSlotRuntime(slot: HostSlot): SlotRuntime {
  return { containerPort: slot === 'frontend' ? 3000 : 4000, healthPath: '/' };
}

export function slotRuntime(
  slot: HostSlot,
  runtimes?: SlotRuntimes,
): SlotRuntime {
  return runtimes?.[slot] ?? fallbackSlotRuntime(slot);
}

export function defaultHostAssignment(
  environment: EnvironmentDraft,
  slots: readonly HostSlot[],
  machineId?: string,
  runtimes?: SlotRuntimes,
): HostAssignment {
  return {
    ...(machineId ? { machineId } : {}),
    requestId: crypto.randomUUID(),
    config: {
      ports: slots.map((slot) => ({
        slot,
        containerPort: slotRuntime(slot, runtimes).containerPort,
      })),
      health: slots.map((slot) => ({
        slot,
        path: slotRuntime(slot, runtimes).healthPath,
      })),
      ingress: {
        mode:
          slots.includes('frontend') || environment.role === 'production'
            ? 'tunnel'
            : 'direct',
        publicUrl: null,
      },
    },
  };
}

export function slotContainerPort(
  config: HostAssignmentConfig,
  slot: HostSlot,
  runtimes?: SlotRuntimes,
): number {
  return (
    config.ports.find((port) => port.slot === slot)?.containerPort ??
    slotRuntime(slot, runtimes).containerPort
  );
}

export function slotHealthPath(
  config: HostAssignmentConfig,
  slot: HostSlot,
  runtimes?: SlotRuntimes,
): string {
  const health = config.health.find((item) => item.slot === slot);
  return health ? (health.path ?? '') : slotRuntime(slot, runtimes).healthPath;
}

export function withSlotContainerPort(
  config: HostAssignmentConfig,
  slot: HostSlot,
  containerPort: number,
): HostAssignmentConfig {
  const ports = config.ports.some((port) => port.slot === slot)
    ? config.ports.map((port) =>
        port.slot === slot ? { slot, containerPort } : port,
      )
    : [...config.ports, { slot, containerPort }];
  return { ...config, ports };
}

export function withSlotHealthPath(
  config: HostAssignmentConfig,
  slot: HostSlot,
  path: string,
): HostAssignmentConfig {
  const next = { slot, path: path || null };
  const health = config.health.some((item) => item.slot === slot)
    ? config.health.map((item) => (item.slot === slot ? next : item))
    : [...config.health, next];
  return { ...config, health };
}

export function fitHostAssignments(
  environments: readonly EnvironmentDraft[],
  slots: readonly HostSlot[],
  runtimes?: SlotRuntimes,
): EnvironmentDraft[] {
  return environments.map((environment) => {
    const binding = environment.hostAssignment;
    if (!binding) return environment;
    const config = binding.config;
    return {
      ...environment,
      hostAssignment: {
        ...binding,
        config: {
          ...config,
          ports: slots.map((slot) => ({
            slot,
            containerPort: slotContainerPort(config, slot, runtimes),
          })),
          health: slots.map((slot) => ({
            slot,
            path:
              config.health.find((item) => item.slot === slot)?.path ??
              slotRuntime(slot, runtimes).healthPath,
          })),
        },
      },
    };
  });
}

export function refitHostAssignmentDefaults(
  environments: readonly EnvironmentDraft[],
  previous: SlotRuntimes | undefined,
  next: SlotRuntimes | undefined,
): readonly EnvironmentDraft[] {
  let changed = false;
  const refitted = environments.map((environment) => {
    const binding = environment.hostAssignment;
    if (!binding) return environment;
    const ports = binding.config.ports.map((port) => {
      const from = slotRuntime(port.slot, previous).containerPort;
      const to = slotRuntime(port.slot, next).containerPort;
      return port.containerPort === from && from !== to
        ? { ...port, containerPort: to }
        : port;
    });
    const health = binding.config.health.map((item) => {
      const from = slotRuntime(item.slot, previous).healthPath;
      const to = slotRuntime(item.slot, next).healthPath;
      return item.path === from && from !== to ? { ...item, path: to } : item;
    });
    if (
      ports.every((port, index) => port === binding.config.ports[index]) &&
      health.every((item, index) => item === binding.config.health[index])
    )
      return environment;
    changed = true;
    return {
      ...environment,
      hostAssignment: {
        ...binding,
        config: { ...binding.config, ports, health },
      },
    };
  });
  return changed ? refitted : environments;
}
