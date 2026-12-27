import type {
  DeploymentProvisioningEnvSet,
  DeploymentProvisioningRequest,
  DeploymentProvisioningTargetRequest,
  EnvLane,
  EnvOwnershipMode,
  CreatableEnvProvider,
  EnvTargetSlot,
  RenderDeployMethod,
  RenderRuntime,
} from '@/shared/api/contracts';

export const renderRuntimeOptions: Array<{
  value: RenderRuntime;
  label: string;
}> = [
  { value: 'docker', label: 'Dockerfile' },
  { value: 'node', label: 'Node.js / Bun' },
  { value: 'python', label: 'Python' },
  { value: 'ruby', label: 'Ruby' },
  { value: 'go', label: 'Go' },
  { value: 'rust', label: 'Rust' },
  { value: 'elixir', label: 'Elixir' },
];

type FallbackKind = 'frontend' | 'backend';

const FALLBACK_BY_KIND: Record<
  FallbackKind,
  Omit<DeploymentProvisioningTargetRequest, 'ownershipMode' | 'env'>
> = {
  frontend: {
    slot: 'frontend',
    provider: 'vercel',
    branchName: 'uat',
    rootDirectory: '.',
    buildCommand: 'npm run build',
    renderEnvironmentName: 'uat',
  },
  backend: {
    slot: 'backend',
    provider: 'render',
    branchName: 'uat',
    rootDirectory: 'backend',
    buildCommand: 'npm run build',
    startCommand: 'npm run start',
    renderDeployMethod: 'native_git',
    renderServiceType: 'web_service',
    renderRuntime: 'docker',
    renderInstanceType: 'free',
    renderRegion: 'singapore',
    renderEnvironmentName: 'uat',
    dockerContext: 'backend',
    dockerfilePath: 'backend/Dockerfile',
  },
};

export function blankEnvSet(
  lane: EnvLane = 'preview',
): DeploymentProvisioningEnvSet {
  return { lane, vars: [] };
}

export function activeBranch(branchName: string | undefined): 'uat' | 'main' {
  return branchName?.trim() === 'main' ? 'main' : 'uat';
}

export function fallbackTarget(
  selectedProjectKind?: FallbackKind,
  ownershipMode: EnvOwnershipMode = 'flowci_managed',
): DeploymentProvisioningTargetRequest {
  const kind = selectedProjectKind ?? 'backend';
  return {
    ...FALLBACK_BY_KIND[kind],
    ownershipMode,
    env: [blankEnvSet()],
  };
}

export function updateTargetAt(
  value: DeploymentProvisioningRequest,
  index: number,
  patch: Partial<DeploymentProvisioningTargetRequest>,
): DeploymentProvisioningRequest {
  return {
    ...value,
    targets: value.targets.map((target, currentIndex) =>
      currentIndex === index ? { ...target, ...patch } : target,
    ),
  };
}

export interface VariableRow {
  key: string;
  values: Record<EnvLane, string>;
}

export function blankVariableRow(): VariableRow {
  return { key: '', values: { preview: '', production: '' } };
}

export function isBlankRow(row: VariableRow): boolean {
  return !row.key && !row.values.preview && !row.values.production;
}

export function variableLanes(
  target: DeploymentProvisioningTargetRequest,
): EnvLane[] {
  if (target.provider === 'render' && target.ownershipMode === 'byo') {
    return [
      activeBranch(target.branchName) === 'main' ? 'production' : 'preview',
    ];
  }
  return ['preview', 'production'];
}

function laneVars(
  target: DeploymentProvisioningTargetRequest,
  lane: EnvLane,
): DeploymentProvisioningEnvSet['vars'] {
  return target.env?.find((envSet) => envSet.lane === lane)?.vars ?? [];
}

export function variableRows(
  target: DeploymentProvisioningTargetRequest,
): VariableRow[] {
  const preview = laneVars(target, 'preview');
  const production = laneVars(target, 'production');
  const count = Math.max(1, preview.length, production.length);
  return Array.from({ length: count }, (_, index) => ({
    key: preview[index]?.key ?? production[index]?.key ?? '',
    values: {
      preview: preview[index]?.value ?? '',
      production: production[index]?.value ?? '',
    },
  }));
}

export function withVariableRows(
  target: DeploymentProvisioningTargetRequest,
  rows: readonly VariableRow[],
): DeploymentProvisioningTargetRequest {
  return {
    ...target,
    env: variableLanes(target).map((lane) => ({
      lane,
      vars: rows.map((row) => ({ key: row.key, value: row.values[lane] })),
    })),
  };
}

export function variableReviewLines(
  targets: readonly DeploymentProvisioningTargetRequest[],
): string[] {
  return targets.map((target) => {
    const counts = variableLanes(target).map(
      (lane) =>
        `${variableLaneLabel(lane, target)} ${laneVars(target, lane).length || 'none'}`,
    );
    const prefix = targets.length > 1 ? `${targetKindLabel(target)} · ` : '';
    return prefix + counts.join(' · ');
  });
}

export function providerLabel(provider: CreatableEnvProvider): string {
  return provider === 'render' ? 'Render' : 'Vercel';
}

export function targetKindLabel(
  target: DeploymentProvisioningTargetRequest,
): string {
  return target.provider === 'vercel' ? 'Vercel frontend' : 'Render backend';
}

export function defaultProjectPlaceholder(
  repoShape: string,
  target: DeploymentProvisioningTargetRequest,
): string {
  if (repoShape === 'multi' || repoShape === 'microservices') {
    return target.slot === 'frontend' ? 'app-frontend-uat' : 'app-backend-uat';
  }
  return 'project-name-uat';
}

const BYO_NATIVE_RENDER_NOTE = 'Render must have access to the repository.';

export function targetSummary(
  target: DeploymentProvisioningTargetRequest,
): string {
  const instance =
    target.provider === 'render'
      ? `${target.renderInstanceType?.trim() || 'free'} web service`
      : null;
  const account =
    target.ownershipMode === 'byo'
      ? `Your ${providerLabel(target.provider)} account`
      : "Your organization's account";
  return [account, instance].filter(Boolean).join(' · ');
}

export function targetAccessNote(
  target: DeploymentProvisioningTargetRequest,
): string | null {
  const connectsGit =
    target.provider === 'render' &&
    target.ownershipMode === 'byo' &&
    target.renderDeployMethod === 'native_git';
  return connectsGit ? BYO_NATIVE_RENDER_NOTE : null;
}

export function targetFieldAriaLabel(
  base: string,
  targetIndex: number,
): string {
  return targetIndex === 0 ? base : `${base} ${targetIndex + 1}`;
}

export function targetVarAriaLabel(
  base: string,
  targetIndex: number,
  variableIndex: number,
): string {
  return targetIndex === 0
    ? `${base} ${variableIndex + 1}`
    : `${base} ${targetIndex + 1}-${variableIndex + 1}`;
}

export function isPackagedRenderDeploy(
  method: RenderDeployMethod | undefined,
): boolean {
  return method !== 'native_git' && method !== 'existing_service';
}

export function optionalTrim(value: string | undefined): string | undefined {
  return value?.trim() || undefined;
}

export function targetBranchName(value: string | undefined): string {
  return value?.trim() || 'uat';
}

function defaultProviderForSlot(slot: EnvTargetSlot): CreatableEnvProvider {
  return slot === 'frontend' ? 'vercel' : 'render';
}

function defaultRootDirectory(
  slot: EnvTargetSlot,
  repoShapeId: string | undefined,
): string {
  return repoShapeId === 'microservices' ? slot : '.';
}

export function defaultProvisioningTarget(
  slot: EnvTargetSlot,
  projectName: string,
  repoShapeId?: string,
): DeploymentProvisioningTargetRequest {
  const normalizedSlot: EnvTargetSlot =
    slot === 'frontend' ? 'frontend' : 'backend';
  const provider = defaultProviderForSlot(normalizedSlot);
  const render = provider === 'render';
  return {
    slot: normalizedSlot,
    provider,
    ownershipMode: 'flowci_managed',
    projectName,
    branchName: 'uat',
    rootDirectory: defaultRootDirectory(normalizedSlot, repoShapeId),
    buildCommand: render ? 'npm ci && npm run build' : 'npm run build',
    startCommand: render ? 'npm run start:prod' : undefined,
    renderDeployMethod: render ? 'native_git' : undefined,
    renderServiceType: render ? 'web_service' : undefined,
    renderRuntime: render ? 'docker' : undefined,
    renderInstanceType: render ? 'free' : undefined,
    env: [{ lane: 'preview' as const, vars: [] }],
  };
}

function sameSlots(
  targets: readonly DeploymentProvisioningTargetRequest[],
  seeds: readonly { slot: EnvTargetSlot }[],
): boolean {
  return (
    targets.length === seeds.length &&
    targets.every((target, index) => target.slot === seeds[index]?.slot)
  );
}

export function reseedTargets(
  targets: readonly DeploymentProvisioningTargetRequest[],
  previous: readonly { slot: EnvTargetSlot; projectName: string }[],
  next: readonly { slot: EnvTargetSlot; projectName: string }[],
  repoShapeId?: string,
): DeploymentProvisioningTargetRequest[] {
  if (!sameSlots(targets, next)) {
    return next.map((seed) =>
      defaultProvisioningTarget(seed.slot, seed.projectName, repoShapeId),
    );
  }
  return targets.map((target, index) => {
    const name = target.projectName ?? '';
    const followsDefault =
      name === '' || name === (previous[index]?.projectName ?? '');
    return followsDefault
      ? { ...target, projectName: next[index]?.projectName ?? name }
      : target;
  });
}

export function variableLaneLabel(
  lane: EnvLane,
  target: DeploymentProvisioningTargetRequest,
): string {
  return lane === 'production' ? 'Production' : activeBranch(target.branchName);
}

export function targetNameLabel(
  target: DeploymentProvisioningTargetRequest,
): string {
  return target.provider === 'vercel'
    ? 'Vercel project name'
    : 'Render service name';
}

export function sanitizeProvisioningTarget(
  target: DeploymentProvisioningTargetRequest,
): DeploymentProvisioningTargetRequest {
  return {
    ...target,
    projectName: optionalTrim(target.projectName),
    branchName: targetBranchName(target.branchName),
    rootDirectory: optionalTrim(target.rootDirectory),
    buildCommand: optionalTrim(target.buildCommand),
    startCommand: optionalTrim(target.startCommand),
  };
}
