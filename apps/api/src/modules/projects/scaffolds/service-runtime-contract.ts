import type { ServiceRuntimeContract } from '#kernel/ports/deployment-runtime.port';

export type CanonicalStack =
  'nestjs' | 'nodejs' | 'nextjs' | 'react' | 'dotnet';

export const SCAFFOLD_RUNTIME_CONTRACTS = {
  nestjs: { slot: 'backend', containerPort: 3000, healthPath: '/health' },
  nodejs: { slot: 'backend', containerPort: 3000, healthPath: '/health' },
  dotnet: { slot: 'backend', containerPort: 8080, healthPath: '/health' },
  nextjs: { slot: 'frontend', containerPort: 3000, healthPath: '/' },
  react: { slot: 'frontend', containerPort: 8080, healthPath: '/' },
} as const satisfies Readonly<Record<CanonicalStack, ServiceRuntimeContract>>;

export function normalizeProjectStack(
  stack: string | null | undefined,
): CanonicalStack {
  const normalized = (stack ?? '').trim().toLowerCase();

  if (normalized === '') return 'nodejs';
  if (normalized.includes('dotnet')) return 'dotnet';
  if (normalized.includes('next')) return 'nextjs';
  if (normalized.includes('react') && !normalized.includes('react-native')) {
    return 'react';
  }
  if (normalized.includes('nest')) return 'nestjs';
  if (normalized.includes('node')) return 'nodejs';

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
