import type {
  DeploymentTarget,
  EnvLane,
  EnvVarMetadata,
  ProjectBranchPreview,
  ProjectDeploymentHistoryItem,
  ProjectDeploymentsResponse,
  ProjectPreviewsResponse,
} from '@/shared/api/contracts';

import { deployedAgo, previewStatusTone } from '../../model/projects-rules';
import { providerDisplayName } from './provider-urls';

export const PRODUCTION_BRANCH = 'main';
export const UAT_BRANCH = 'uat';

export type HostingEnvironmentKind = 'production' | 'uat' | 'previews';

export type HostingTone = 'ok' | 'pending' | 'danger' | 'idle';

export interface HostingEnvironment {
  kind: HostingEnvironmentKind;
  label: string;
  lane: EnvLane;
  branch: string | null;
  tone: HostingTone;
  subLabel: string;
  preview: ProjectBranchPreview | null;
  previewBranches: string[];
}

export interface HostingEnvironmentInput {
  target: Pick<DeploymentTarget, 'id' | 'branchName'>;
  siblings?: ReadonlyArray<Pick<DeploymentTarget, 'id' | 'branchName'>>;
  previews: ReadonlyArray<ProjectBranchPreview> | null;
  metadata: ReadonlyArray<EnvVarMetadata>;
  deployments: ReadonlyArray<ProjectDeploymentHistoryItem>;
}

const STATUS_WORDS: Record<ProjectBranchPreview['status'], string> = {
  queued: 'queued',
  building: 'building',
  ready: 'live',
  failed: 'failed',
  canceled: 'canceled',
  superseded: 'replaced',
  unknown: 'unknown',
  not_deployed: 'not deployed',
  suspended: 'suspended',
};

export function isNamedEnvironmentBranch(branch: string): boolean {
  return branch === PRODUCTION_BRANCH || branch === UAT_BRANCH;
}

function forTarget<T extends { targetId: string }>(
  items: ReadonlyArray<T>,
  targetId: string,
): T[] {
  return items.filter((item) => item.targetId === targetId);
}

function metadataForTarget(
  metadata: ReadonlyArray<EnvVarMetadata>,
  targetId: string,
): EnvVarMetadata[] {
  return metadata.filter(
    (item) => item.deploymentTargetId === targetId && !item.removedAt,
  );
}

export function targetBranchSet(input: HostingEnvironmentInput): Set<string> {
  const branches = new Set<string>([input.target.branchName].filter(Boolean));
  for (const preview of forTarget(input.previews ?? [], input.target.id))
    branches.add(preview.branch);
  for (const item of metadataForTarget(input.metadata, input.target.id)) {
    if (item.gitBranch) branches.add(item.gitBranch);
  }
  if (input.previews === null) {
    for (const deploy of forTarget(input.deployments, input.target.id)) {
      if (deploy.branch) branches.add(deploy.branch);
    }
  }
  return branches;
}

export function previewForBranch(
  previews: ReadonlyArray<ProjectBranchPreview> | null,
  targetId: string,
  branch: string,
): ProjectBranchPreview | null {
  return (
    forTarget(previews ?? [], targetId).find(
      (preview) => preview.branch === branch,
    ) ?? null
  );
}

export function environmentTone(
  preview: Pick<ProjectBranchPreview, 'status'> | null,
): HostingTone {
  if (!preview || preview.status === 'not_deployed') return 'idle';
  return previewStatusTone(preview.status);
}

export function environmentStatusWord(
  preview: Pick<ProjectBranchPreview, 'status'> | null,
  previewsKnown: boolean,
): string {
  if (preview) return STATUS_WORDS[preview.status];
  return previewsKnown ? 'not deployed' : 'status unknown';
}

function branchEnvironment(
  kind: 'production' | 'uat',
  branch: string,
  input: HostingEnvironmentInput,
): HostingEnvironment {
  const preview = previewForBranch(input.previews, input.target.id, branch);
  return {
    kind,
    label: kind === 'production' ? 'Production' : 'UAT',
    lane: kind === 'production' ? 'production' : 'preview',
    branch,
    tone: environmentTone(preview),
    subLabel: `${branch} · ${environmentStatusWord(preview, input.previews !== null)}`,
    preview,
    previewBranches: [],
  };
}

const TONE_RANK: Record<HostingTone, number> = {
  danger: 3,
  pending: 2,
  ok: 1,
  idle: 0,
};

export function loudestTone(tones: ReadonlyArray<HostingTone>): HostingTone {
  return tones.reduce<HostingTone>(
    (loudest, tone) => (TONE_RANK[tone] > TONE_RANK[loudest] ? tone : loudest),
    'idle',
  );
}

export function branchCountLabel(count: number): string {
  return `${count} ${count === 1 ? 'branch' : 'branches'}`;
}

function previewsEnvironment(
  branches: string[],
  input: HostingEnvironmentInput,
): HostingEnvironment {
  const tones = branches.map((branch) =>
    environmentTone(previewForBranch(input.previews, input.target.id, branch)),
  );
  return {
    kind: 'previews',
    label: 'Previews',
    lane: 'preview',
    branch: null,
    tone: loudestTone(tones),
    subLabel: branchCountLabel(branches.length),
    preview: null,
    previewBranches: branches,
  };
}

export function deriveHostingEnvironments(
  input: HostingEnvironmentInput,
): HostingEnvironment[] {
  const branches = targetBranchSet(input);
  const claimed = new Set(
    (input.siblings ?? [])
      .filter((sibling) => sibling.id !== input.target.id && sibling.branchName)
      .map((sibling) => sibling.branchName as string),
  );
  const environments: HostingEnvironment[] = [];
  if (!claimed.has(PRODUCTION_BRANCH))
    environments.push(
      branchEnvironment('production', PRODUCTION_BRANCH, input),
    );
  if (branches.has(UAT_BRANCH) && !claimed.has(UAT_BRANCH))
    environments.push(branchEnvironment('uat', UAT_BRANCH, input));
  const previewBranches = [...branches]
    .filter((branch) => !isNamedEnvironmentBranch(branch))
    .sort();
  if (previewBranches.length)
    environments.push(previewsEnvironment(previewBranches, input));
  if (!environments.length)
    environments.push(
      branchEnvironment('production', PRODUCTION_BRANCH, input),
    );
  return environments;
}

export function selectEnvironment(
  environments: ReadonlyArray<HostingEnvironment>,
  kind: HostingEnvironmentKind,
): HostingEnvironment {
  return (
    environments.find((environment) => environment.kind === kind) ??
    environments[0]
  );
}

export function resolvePreviewBranch(
  branches: ReadonlyArray<string>,
  asked: string | null,
): string | null {
  if (asked && branches.includes(asked)) return asked;
  return branches[0] ?? null;
}

export { nextTabIndex } from '../../model/projects-rules';

export interface EnvironmentDeploys {
  items: ProjectDeploymentHistoryItem[];
  byBranch: boolean;
}

function newestFirst(
  a: ProjectDeploymentHistoryItem,
  b: ProjectDeploymentHistoryItem,
): number {
  return b.createdAt.localeCompare(a.createdAt);
}

export function targetDeploys(
  deployments: ReadonlyArray<ProjectDeploymentHistoryItem>,
  targetId: string,
): ProjectDeploymentHistoryItem[] {
  return forTarget(deployments, targetId).sort(newestFirst);
}

function deployMatches(
  deploy: ProjectDeploymentHistoryItem,
  environment: Pick<HostingEnvironment, 'kind' | 'branch'>,
): boolean {
  if (!deploy.branch) return false;
  if (environment.kind === 'previews')
    return !isNamedEnvironmentBranch(deploy.branch);
  return deploy.branch === environment.branch;
}

export function deploysForEnvironment(
  deployments: ReadonlyArray<ProjectDeploymentHistoryItem>,
  targetId: string,
  environment: Pick<HostingEnvironment, 'kind' | 'branch'>,
): EnvironmentDeploys {
  const all = targetDeploys(deployments, targetId);
  if (!all.some((deploy) => deploy.branch))
    return { items: all, byBranch: false };
  return {
    items: all.filter((deploy) => deployMatches(deploy, environment)),
    byBranch: true,
  };
}

export const RECENT_DEPLOY_LIMIT = 5;

export interface HostingNoticeInput {
  provider: DeploymentTarget['provider'];
  deployments: Pick<
    ProjectDeploymentsResponse,
    'mode' | 'providerError'
  > | null;
  deploymentsError: string | null;
  previews: Pick<ProjectPreviewsResponse, 'providerError'> | null;
  previewsError: string | null;
}

function providerUnanswered(input: HostingNoticeInput): boolean {
  if (
    input.deployments?.providerError ||
    input.deployments?.mode === 'unavailable'
  )
    return true;
  return Boolean(input.previews?.providerError);
}

export function hostingNotice(input: HostingNoticeInput): string | null {
  if (providerUnanswered(input)) {
    return `${providerDisplayName(input.provider)} didn't answer, so deploy history may be incomplete.`;
  }
  if (input.deploymentsError || input.previewsError) {
    return "ALPHACI couldn't load deploy history, so it may be incomplete.";
  }
  return null;
}

const SLOT_LABELS: Readonly<Record<string, string>> = {
  frontend: 'Frontend',
  backend: 'Backend',
};

function slotLabel(slot: string): string {
  return (
    SLOT_LABELS[slot] ?? `${slot.slice(0, 1).toUpperCase()}${slot.slice(1)}`
  );
}

export interface ServiceMeta {
  summary: string;
  builds: boolean;
  buildCommand: string | null;
  rootDirectory: string;
}

function runsPushedImage(
  target: Pick<DeploymentTarget, 'imageUrl' | 'deploymentStrategy'>,
): boolean {
  return (
    Boolean(target.imageUrl) ||
    target.deploymentStrategy === 'render_image_pushed'
  );
}

export function serviceMeta(
  target: Pick<
    DeploymentTarget,
    | 'provider'
    | 'slot'
    | 'buildCommand'
    | 'rootDirectory'
    | 'imageUrl'
    | 'deploymentStrategy'
  >,
): ServiceMeta {
  const image = runsPushedImage(target);
  const source = image ? "deploys the pipeline's image" : 'deploys from Git';
  return {
    summary: [
      providerDisplayName(target.provider),
      slotLabel(target.slot),
      source,
    ].join(' · '),
    builds: !image,
    buildCommand: target.buildCommand?.trim() || null,
    rootDirectory: target.rootDirectory?.trim() || '.',
  };
}

const TARGET_STATUS: Readonly<
  Record<DeploymentTarget['status'], { label: string; tone: HostingTone }>
> = {
  active: { label: 'Active', tone: 'ok' },
  missing: { label: 'Missing at provider', tone: 'danger' },
  failed: { label: 'Failed', tone: 'danger' },
};

export function targetStatusPill(status: DeploymentTarget['status']): {
  label: string;
  tone: HostingTone;
} {
  return TARGET_STATUS[status] ?? { label: status, tone: 'idle' };
}

function laneKeys(
  metadata: ReadonlyArray<EnvVarMetadata>,
  targetId: string,
  lane: EnvLane,
  branch: string | null,
): Set<string> {
  return new Set(
    variablesInScope(metadata, targetId, lane, branch).map((item) => item.key),
  );
}

export function variablesInScope(
  metadata: ReadonlyArray<EnvVarMetadata>,
  targetId: string,
  lane: EnvLane,
  branch: string | null,
): EnvVarMetadata[] {
  return metadataForTarget(metadata, targetId)
    .filter(
      (item) =>
        item.lane === lane &&
        (lane === 'production' || item.gitBranch === branch),
    )
    .sort((a, b) => a.key.localeCompare(b.key));
}

export function missingLaneKeys(
  metadata: ReadonlyArray<EnvVarMetadata>,
  targetId: string,
  lane: EnvLane,
  branch: string | null,
): string[] {
  if (lane === 'production') return [];
  const here = laneKeys(metadata, targetId, lane, branch);
  return [...laneKeys(metadata, targetId, 'production', null)]
    .filter((key) => !here.has(key))
    .sort();
}

export function variableCountLabel(count: number): string {
  return `${count} ${count === 1 ? 'variable' : 'variables'}`;
}

export function variablesScopeLabel(
  lane: EnvLane,
  branch: string | null,
): string {
  if (lane === 'production') return `Production · branch ${PRODUCTION_BRANCH}`;
  return `Preview · branch ${branch ?? ''}`;
}

export function variablesScopeLine(
  lane: EnvLane,
  branch: string | null,
  count: number,
): string {
  return `${variablesScopeLabel(lane, branch)} · ${variableCountLabel(count)}`;
}

export function variableSetLabel(
  item: Pick<EnvVarMetadata, 'lastProvisionedAt' | 'lastProvisionedBy'>,
  now: number = Date.now(),
): string {
  const by = item.lastProvisionedBy ? ` by ${item.lastProvisionedBy}` : '';
  return `set ${deployedAgo(item.lastProvisionedAt, now)}${by}`;
}

export function missingKeysHeadline(count: number): string {
  return `${variableCountLabel(count)} set in Production ${count === 1 ? 'is' : 'are'} missing here`;
}

export type HostingEmptyBody =
  'create' | 'role_forbidden' | 'disabled' | 'not_provisioned';

export function hostingEmptyBody(input: {
  canManage: boolean;
  envProvisioningEnabled: boolean;
  provisioned: boolean;
}): HostingEmptyBody {
  if (!input.canManage) return 'role_forbidden';
  if (!input.envProvisioningEnabled) return 'disabled';
  return input.provisioned ? 'create' : 'not_provisioned';
}

export function environmentAddress(
  environment: Pick<HostingEnvironment, 'kind' | 'preview'>,
  servicePublicUrl: string | null,
): string | null {
  const own = environment.preview?.previewUrl?.trim();
  if (own) return own;
  return environment.kind === 'production' ? servicePublicUrl : null;
}

export function isKnownUndeployed(
  environment: Pick<HostingEnvironment, 'preview'>,
  previewsKnown: boolean,
): boolean {
  if (environment.preview) return environment.preview.status === 'not_deployed';
  return previewsKnown;
}

export function undeployedSentence(
  branch: string,
  hasAddress: boolean,
): string {
  const where = hasAddress ? 'publishes to this address' : 'publishes it';
  return `Nothing is deployed here yet. The first merge into ${branch} ${where}.`;
}

const TONE_WORDS: Record<HostingTone, string> = {
  ok: 'Live',
  pending: 'Deploying',
  danger: 'Failed',
  idle: 'Not deployed',
};

export function environmentPillLabel(
  environment: Pick<HostingEnvironment, 'kind' | 'preview' | 'tone'>,
  previewsKnown: boolean,
): string {
  if (environment.kind === 'previews') return TONE_WORDS[environment.tone];
  const word = environmentStatusWord(environment.preview, previewsKnown);
  return `${word.slice(0, 1).toUpperCase()}${word.slice(1)}`;
}

const DEPLOY_TONES: Readonly<Record<string, HostingTone>> = {
  ready: 'ok',
  failed: 'danger',
  error: 'danger',
  canceled: 'danger',
  cancelled: 'danger',
  queued: 'pending',
  building: 'pending',
  initializing: 'pending',
};

export function deployTone(status: string): HostingTone {
  return DEPLOY_TONES[status.toLowerCase()] ?? 'idle';
}

export function environmentScopeBranch(
  environment: Pick<HostingEnvironment, 'kind' | 'branch'>,
  previewBranch: string | null,
): string | null {
  if (environment.kind === 'production') return null;
  return environment.kind === 'previews' ? previewBranch : environment.branch;
}
