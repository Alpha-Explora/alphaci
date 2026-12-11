import type { ServiceRuntimeContract } from '#kernel/ports/deployment-runtime.port';

export const SCAFFOLD_STACKS = [
  'nestjs',
  'nodejs',
  'nextjs',
  'react',
  'dotnet',
] as const;

export type ScaffoldStack = (typeof SCAFFOLD_STACKS)[number];

export const SCAFFOLD_RUNTIME_CONTRACTS = {
  nestjs: { slot: 'backend', containerPort: 3000, healthPath: '/health' },
  nodejs: { slot: 'backend', containerPort: 3000, healthPath: '/health' },
  dotnet: { slot: 'backend', containerPort: 8080, healthPath: '/health' },
  nextjs: { slot: 'frontend', containerPort: 3000, healthPath: '/' },
  react: { slot: 'frontend', containerPort: 8080, healthPath: '/' },
} as const satisfies Readonly<Record<ScaffoldStack, ServiceRuntimeContract>>;

export function normalizeProjectStack(
  stack: string | null | undefined,
): ScaffoldStack {
  const value = (stack ?? '').trim();
  if (value === '') return 'nodejs';
  const scaffoldStack = SCAFFOLD_STACKS.find((known) => known === value);
  if (scaffoldStack) return scaffoldStack;

  throw new Error(
    `Unsupported project stack '${stack}'. The scaffold can emit nextjs, react, nestjs, nodejs or dotnet; a stack outside that set needs a scaffold before it can be provisioned.`,
  );
}

export function scaffoldRuntimeContract(
  projectTypeId: string | null | undefined,
): ServiceRuntimeContract | null {
  if (!projectTypeId?.trim()) return null;
  try {
    return SCAFFOLD_RUNTIME_CONTRACTS[normalizeProjectStack(projectTypeId)];
  } catch {
    return null;
  }
}
