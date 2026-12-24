import type {
  AppRole,
  DeploymentTarget,
  DeploymentTargetSyncResponse,
  DetachDeploymentTargetResponse,
  EnvEnvironment,
  EnvVarMetadata,
  ProjectOverviewResponse,
  ReinstallDeploymentSecretsResponse,
  WorkflowFileMetadata,
  WorkflowSettings,
} from '@/shared/api/contracts';

import {
  canManageEnvVars,
  canManageHosting,
  canManageProjectLifecycle,
} from '@alphaci/persona-rules';
import { isFailedConclusion } from './github-conclusion';
import type { SpecialAccess } from '@/shared/api/special-access';
import { isPullRequestRole } from './pull-request-compose-rules';

export type ProjectDetailTab =
  | 'overview'
  | 'board'
  | 'code'
  | 'commits'
  | 'pulls'
  | 'checklists'
  | 'pipeline'
  | 'hosting'
  | 'qa'
  | 'po'
  | 'audit'
  | 'history'
  | 'settings';

export const PROJECT_DETAIL_TABS: ReadonlyArray<ProjectDetailTab> = [
  'overview',
  'board',
  'code',
  'commits',
  'pulls',
  'checklists',
  'pipeline',
  'hosting',
  'qa',
  'po',
  'audit',
  'history',
  'settings',
];

export const QA_STUDIO_ROLES: ReadonlySet<AppRole> = new Set<AppRole>([
  'qa',
  'admin',
]);

export const PO_STUDIO_ROLES: ReadonlySet<AppRole> = new Set<AppRole>([
  'lead',
  'admin',
]);

const PROJECT_WIDE_TABS: ReadonlySet<ProjectDetailTab> =
  new Set<ProjectDetailTab>(['board', 'checklists', 'qa', 'po', 'history']);

export function isAboutOneRepository(tab: ProjectDetailTab): boolean {
  return !PROJECT_WIDE_TABS.has(tab);
}

export function canOpenQaStudio(appRole: AppRole | null | undefined): boolean {
  return appRole != null && QA_STUDIO_ROLES.has(appRole);
}

export function canOpenPoStudio(appRole: AppRole | null | undefined): boolean {
  return appRole != null && PO_STUDIO_ROLES.has(appRole);
}

export type StudioTab = Extract<ProjectDetailTab, 'qa' | 'po'>;

export function isStudioTab(tab: ProjectDetailTab): tab is StudioTab {
  return tab === 'qa' || tab === 'po';
}

export function studioTabFor(
  appRole: AppRole | null | undefined,
): StudioTab | null {
  if (canOpenQaStudio(appRole)) return 'qa';
  if (canOpenPoStudio(appRole)) return 'po';
  return null;
}

const PRODUCT_VIEW_ROLES: ReadonlySet<AppRole> = new Set<AppRole>([
  'qa',
  'lead',
]);

export function seesProjectAsProduct(
  appRole: AppRole | null | undefined,
): boolean {
  return appRole != null && PRODUCT_VIEW_ROLES.has(appRole);
}

export function checklistsTabCarriesProjectQa(
  qaScopeKind: 'pending' | 'project' | 'repository',
): boolean {
  return qaScopeKind === 'project';
}

export { canManageEnvVars };

export function showOverviewProductionReadiness(
  appRole: AppRole | null | undefined,
  qaChecklistsEnabled: boolean,
): boolean {
  return qaChecklistsEnabled && appRole === 'member';
}

export { canManageProjectLifecycle };

export { canManageHosting };

export const HOSTING_ROLE_NOTE =
  'Developers and admins can change hosting services and custom domains.';

function allTabsExcept(
  ...hidden: ReadonlyArray<ProjectDetailTab>
): ReadonlySet<ProjectDetailTab> {
  return new Set(PROJECT_DETAIL_TABS.filter((tab) => !hidden.includes(tab)));
}

const OWNER_TABS: ReadonlySet<ProjectDetailTab> = new Set<ProjectDetailTab>([
  'overview',
  'board',
  'checklists',
  'po',
  'audit',
  'history',
  'settings',
]);

const QA_TEAM_TABS: ReadonlySet<ProjectDetailTab> = new Set<ProjectDetailTab>([
  'overview',
  'board',
  'checklists',
  'qa',
  'audit',
  'history',
  'settings',
]);

const ROLE_TABS: Readonly<Record<AppRole, ReadonlySet<ProjectDetailTab>>> = {
  lead: OWNER_TABS,
  member: allTabsExcept('qa', 'po'),
  qa: QA_TEAM_TABS,
  admin: allTabsExcept(),
};

const UNKNOWN_ROLE_TABS: ReadonlySet<ProjectDetailTab> = allTabsExcept(
  'board',
  'checklists',
  'qa',
  'po',
  'history',
);

export function projectDetailTabsForRole(
  appRole: AppRole | null | undefined,
): ReadonlySet<ProjectDetailTab> {
  if (appRole == null) return UNKNOWN_ROLE_TABS;
  return ROLE_TABS[appRole] ?? UNKNOWN_ROLE_TABS;
}

const QA_CAPABILITY_TABS: ReadonlySet<ProjectDetailTab> =
  new Set<ProjectDetailTab>(['board', 'checklists', 'qa', 'po', 'history']);

export function visibleProjectDetailTabs(
  appRole: AppRole | null | undefined,
  flags: Readonly<{ qaChecklistsEnabled: boolean }>,
  specialAccess: readonly SpecialAccess[] = [],
): ProjectDetailTab[] {
  const allowed = new Set(projectDetailTabsForRole(appRole));
  if (appRole === 'member' && specialAccess.includes('qa_release'))
    allowed.add('qa');
  return PROJECT_DETAIL_TABS.filter(
    (tab) =>
      allowed.has(tab) &&
      (flags.qaChecklistsEnabled || !QA_CAPABILITY_TABS.has(tab)),
  );
}

export function tabFromHash(
  hash: string | null | undefined,
): ProjectDetailTab | null {
  const id = hashId(hash);
  if (id in TAB_HASH_ALIASES) return TAB_HASH_ALIASES[id];
  return (PROJECT_DETAIL_TABS as ReadonlyArray<string>).includes(id)
    ? (id as ProjectDetailTab)
    : null;
}

function hashId(hash: string | null | undefined): string {
  return (hash ?? '').replace(/^#/, '');
}

const TAB_HASH_ALIASES: Readonly<Record<string, ProjectDetailTab>> = {
  environment: 'hosting',
  runs: 'pipeline',
  workflow: 'pipeline',
};

export type PipelineView = 'runs' | 'configuration';

export function pipelineViewFromHash(
  hash: string | null | undefined,
): PipelineView {
  return hashId(hash) === 'workflow' ? 'configuration' : 'runs';
}

export function pipelineConfigurationAvailable(
  visible: ReadonlyArray<ProjectDetailTab>,
): boolean {
  return visible.includes('pipeline');
}

export function resolvePipelineView(
  view: PipelineView,
  configurationAvailable: boolean,
): PipelineView {
  return view === 'configuration' && configurationAvailable
    ? 'configuration'
    : 'runs';
}

export type HostingFocus = 'variables';

export function hostingFocusFromHash(
  hash: string | null | undefined,
): HostingFocus | null {
  return hashId(hash) === 'environment' ? 'variables' : null;
}

export function commitsBranchFromUrl(
  hash: string | null | undefined,
  search: string | null | undefined,
): string | null {
  if (tabFromHash(hash) !== 'commits' || !search) return null;
  const branch = new URLSearchParams(search).get('branch')?.trim();
  return branch ? branch : null;
}

export function shouldHighlightMyQaItems(
  search: string | null | undefined,
): boolean {
  if (!search) return false;
  return new URLSearchParams(search).get('focus') === 'my-qa-items';
}

const OTHER_STUDIO: Readonly<Partial<Record<ProjectDetailTab, StudioTab>>> = {
  qa: 'po',
  po: 'qa',
};

export function resolveVisibleTab(
  tab: ProjectDetailTab,
  visible: ReadonlyArray<ProjectDetailTab>,
): ProjectDetailTab {
  if (visible.includes(tab)) return tab;
  const other = OTHER_STUDIO[tab];
  return other && visible.includes(other) ? other : 'overview';
}

export const COVERAGE_THRESHOLD_OPTIONS: Array<{
  value: string;
  label: string;
}> = [
  { value: '0', label: 'None (0%)' },
  { value: '60', label: 'Basic (60%)' },
  { value: '80', label: 'Standard (80%)' },
  { value: '90', label: 'Strict (90%)' },
  { value: '100', label: 'Full (100%)' },
];

export const WORKFLOW_CHECK_OPTIONS: Array<{
  key: keyof WorkflowSettings['checks'];
  label: string;
}> = [
  { key: 'lint', label: 'Lint' },
  { key: 'unit', label: 'Unit tests' },
  { key: 'build', label: 'Build' },
  { key: 'security', label: 'Security' },
];

export function projectQueryStatus(
  hasData: boolean,
  error: string | null,
): 'loading' | 'ready' | 'error' {
  if (hasData) return 'ready';
  if (error) return 'error';
  return 'loading';
}

export function configuredOrNot(value: string | null | undefined): string {
  return value ?? 'Not configured';
}

export function emptyToNull(value: string | null | undefined): string | null {
  const trimmed = value?.trim() ?? '';
  if (!trimmed) return null;
  return trimmed;
}

export function overviewCapabilityFlags(
  overview: ProjectOverviewResponse | null | undefined,
): {
  workflowSettings: boolean | undefined;
  ciRunTracking: boolean | undefined;
  deploymentHistory: boolean | undefined;
} {
  const caps = overview?.capabilities;
  return {
    workflowSettings: caps?.workflowSettings,
    ciRunTracking: caps?.ciRunTracking,
    deploymentHistory: caps?.deploymentHistory,
  };
}

export function overviewTabData(
  overview: ProjectOverviewResponse | null | undefined,
  workflowFilesFallback: WorkflowFileMetadata[] | null | undefined,
): {
  workflowFiles: WorkflowFileMetadata[];
  deploymentTargets: DeploymentTarget[];
  envMetadata: EnvVarMetadata[];
} {
  const files = overview?.workflow.files ?? workflowFilesFallback;
  return {
    workflowFiles: files ?? [],
    deploymentTargets: overview?.deploymentTargets.items ?? [],
    envMetadata: overview?.environment.items ?? [],
  };
}

export function isCiRunsQueryEnabled(input: {
  tab: ProjectDetailTab;
  pipelineView: PipelineView;
  ciRunTrackingEnabled: boolean;
  overviewCiRunTracking: boolean | undefined;
}): boolean {
  return (
    input.tab === 'pipeline' &&
    input.pipelineView === 'runs' &&
    input.ciRunTrackingEnabled &&
    input.overviewCiRunTracking === true
  );
}

export function isDeploymentsQueryEnabled(input: {
  tab: ProjectDetailTab;
  deploymentHistoryEnabled: boolean;
  overviewDeploymentHistory: boolean | undefined;
}): boolean {
  return (
    input.tab === 'hosting' &&
    input.deploymentHistoryEnabled &&
    input.overviewDeploymentHistory === true
  );
}

export function isWorkflowSettingsQueryEnabled(input: {
  tab: ProjectDetailTab;
  pipelineView: PipelineView;
  workflowSettingsPreviewEnabled: boolean;
  overviewWorkflowSettings: boolean | undefined;
}): boolean {
  return (
    input.tab === 'pipeline' &&
    input.pipelineView === 'configuration' &&
    input.workflowSettingsPreviewEnabled &&
    input.overviewWorkflowSettings === true
  );
}

export function snapshotFindingLabel(count: number): string {
  return `${count} finding${count === 1 ? '' : 's'}`;
}

export function hostingProviderLabel(provider: string): string {
  if (provider === 'render') return 'Render backend';
  return 'Vercel frontend';
}

export function ciRunRowClass(conclusion: string | null): string {
  if (isFailedConclusion(conclusion)) return 'failed';
  return 'provisioned';
}

export function previewDiffBadgeClass(status: string): string {
  if (status === 'changed') return 'dash-badge-violet';
  return 'branch-chip';
}

export function coverageHasPreset(threshold: number): boolean {
  const value = String(threshold);
  return COVERAGE_THRESHOLD_OPTIONS.some((option) => option.value === value);
}

export function centralRefIsListed(tags: string[], ref: string): boolean {
  return tags.includes(ref);
}

export function targetSyncLabel(syncing: boolean): string {
  if (syncing) return 'Syncing…';
  return 'Sync';
}

export function logsToggleLabel(open: boolean): string {
  if (open) return 'Hide Logs';
  return 'Logs';
}

export function detachButtonLabel(
  detaching: boolean,
  confirming: boolean,
): string {
  if (detaching) return 'Detaching…';
  if (confirming) return 'Confirm detach';
  return 'Detach';
}

export function saveMetadataLabel(saving: boolean): string {
  if (saving) return 'Saving...';
  return 'Save metadata';
}

export function previewWorkflowLabel(previewing: boolean): string {
  if (previewing) return 'Previewing...';
  return 'Preview';
}

export const UPDATE_PR_ROLE_NOTE =
  'A Developer, Product owner or admin can open the workflow update pull request.';

export const UPDATE_PR_TARGET_NOTE =
  'Opens a pull request into dev (or uat when there is no dev branch).';

export type WorkflowUpdateAccess = 'open' | 'role' | 'unavailable';

export function workflowUpdateAccess(input: {
  appRole: AppRole | null | undefined;
  workflowTabVisible: boolean;
  updatePrEnabled: boolean;
  settingsPreviewEnabled: boolean;
  projectWorkflowSettings: boolean | undefined;
}): WorkflowUpdateAccess {
  const offered =
    input.updatePrEnabled &&
    input.settingsPreviewEnabled &&
    input.projectWorkflowSettings === true;
  if (!offered) return 'unavailable';
  return input.workflowTabVisible && isPullRequestRole(input.appRole)
    ? 'open'
    : 'role';
}

export function createUpdatePrLabel(creating: boolean): string {
  if (creating) return 'Creating...';
  return 'Create update PR';
}

export function targetSyncMessage(
  response: DeploymentTargetSyncResponse,
): string {
  const findingCount = response.findings.length;
  if (response.mode === 'provider_live') {
    return liveSyncMessage(findingCount);
  }
  return localSyncMessage(findingCount, liveCheckUnavailable(response));
}

function liveSyncMessage(findingCount: number): string {
  if (findingCount) {
    return `Live status check completed with ${snapshotFindingLabel(findingCount)}.`;
  }
  return 'Live status check completed.';
}

function localSyncMessage(
  findingCount: number,
  liveCheckFailed: boolean,
): string {
  const suffix = liveCheckFailed ? ' (live check unavailable)' : '';
  if (findingCount) {
    return `Local metadata sync completed with ${snapshotFindingLabel(findingCount)}.${suffix}`;
  }
  return `Local metadata sync completed.${suffix}`;
}

function liveCheckUnavailable(response: DeploymentTargetSyncResponse): boolean {
  return response.findings.some(
    (finding) => finding.code === 'provider_live_check_failed',
  );
}

export function targetDetachMessage(
  response: DetachDeploymentTargetResponse,
  target: DeploymentTarget,
): string {
  if (response.providerResourceDeleted) {
    return `Target detached from ALPHACI and the ${target.provider} resource was deleted.`;
  }
  if (response.providerDeleteError) {
    return detachProviderErrorMessage(response.providerDeleteError, target);
  }
  return 'Target detached from ALPHACI. Provider resource was not deleted.';
}

function detachProviderErrorMessage(
  providerDeleteError: string,
  target: DeploymentTarget,
): string {
  return `Target detached from ALPHACI, but the ${target.provider} resource could not be deleted automatically (${providerDeleteError}). Ask an ALPHACI admin to remove it.`;
}

const RENDER_ENVIRONMENT_NAMES: readonly EnvEnvironment[] = [
  'dev',
  'test',
  'uat',
  'production',
];

export function renderEnvironmentNameOf(value: unknown): EnvEnvironment | null {
  return RENDER_ENVIRONMENT_NAMES.find((name) => name === value) ?? null;
}

export function withKnownLinks(
  previous: DeploymentTarget | undefined,
  updated: DeploymentTarget,
): DeploymentTarget {
  if (!previous) return updated;
  return {
    ...updated,
    publicUrl: updated.publicUrl ?? previous.publicUrl ?? null,
    dashboardUrl: updated.dashboardUrl ?? previous.dashboardUrl ?? null,
  };
}

export function replaceDeploymentTarget(
  overview: ProjectOverviewResponse,
  target: DeploymentTarget,
): ProjectOverviewResponse {
  const items = overview.deploymentTargets.items.map((item) =>
    item.id === target.id ? target : item,
  );
  return {
    ...overview,
    deploymentTargets: {
      ...overview.deploymentTargets,
      items,
    },
  };
}

export function upsertDeploymentTarget(
  overview: ProjectOverviewResponse,
  target: DeploymentTarget,
): ProjectOverviewResponse {
  const exists = overview.deploymentTargets.items.some(
    (item) => item.id === target.id,
  );
  const items = exists
    ? overview.deploymentTargets.items.map((item) =>
        item.id === target.id ? target : item,
      )
    : [target, ...overview.deploymentTargets.items];
  return {
    ...overview,
    deploymentTargets: {
      ...overview.deploymentTargets,
      items,
      count: items.length,
    },
  };
}

export function removeDeploymentTarget(
  overview: ProjectOverviewResponse,
  targetId: string,
): ProjectOverviewResponse {
  const items = overview.deploymentTargets.items.filter(
    (item) => item.id !== targetId,
  );
  return {
    ...overview,
    deploymentTargets: {
      ...overview.deploymentTargets,
      items,
      count: items.length,
    },
  };
}

export function applyTargetChange(
  current: ProjectOverviewResponse | null,
  projectId: string,
  target: DeploymentTarget,
): ProjectOverviewResponse | null {
  if (!current || current.project.id !== projectId) return current;
  return replaceDeploymentTarget(current, target);
}

export function applyTargetCreated(
  current: ProjectOverviewResponse | null,
  projectId: string,
  target: DeploymentTarget,
): ProjectOverviewResponse | null {
  if (!current || current.project.id !== projectId) return current;
  return upsertDeploymentTarget(current, target);
}

export function applyTargetDetached(
  current: ProjectOverviewResponse | null,
  projectId: string,
  targetId: string,
): ProjectOverviewResponse | null {
  if (!current || current.project.id !== projectId) return current;
  return removeDeploymentTarget(current, targetId);
}

export function canReinstallDeploymentSecrets(
  appRole: AppRole | null | undefined,
): boolean {
  return canManageHosting(appRole);
}

export function reinstallSecretsLabel(reinstalling: boolean): string {
  if (reinstalling) return 'Reinstalling…';
  return 'Reinstall deployment secrets';
}

function stringValues(
  record: Record<string, unknown> | null | undefined,
): string[] {
  if (!record) return [];
  return Object.values(record).filter(
    (value): value is string =>
      typeof value === 'string' && value.trim().length > 0,
  );
}

export function reinstallSecretsSuccessMessage(
  response: Partial<
    Pick<
      ReinstallDeploymentSecretsResponse,
      'githubSecrets' | 'githubVariables'
    >
  >,
): string {
  const names = [
    ...stringValues(response.githubSecrets),
    ...stringValues(response.githubVariables),
  ];
  if (!names.length) return 'Deployment secrets reinstalled.';
  return `Deployment secrets reinstalled: ${names.join(', ')}.`;
}

export interface ReinstallSecretsFailure {
  message: string;
  signInHref: string | null;
}

function reinstallErrorStatus(cause: unknown): number | null {
  const status = (cause as { status?: unknown } | null | undefined)?.status;
  return typeof status === 'number' ? status : null;
}

function reinstallErrorDetails(cause: unknown): unknown {
  return (cause as { details?: unknown } | null | undefined)?.details;
}

function messageFromDetails(details: unknown): unknown {
  if (typeof details === 'string') return details;
  if (
    typeof details !== 'object' ||
    details === null ||
    !('message' in details)
  ) {
    return null;
  }
  return (details as { message?: unknown }).message;
}

function normalizeMessageText(message: unknown): string | null {
  if (typeof message === 'string') return message.trim() || null;
  if (!Array.isArray(message)) return null;
  const joined = message
    .filter((part): part is string => typeof part === 'string')
    .join(' ')
    .trim();
  return joined || null;
}

function reinstallErrorServerMessage(cause: unknown): string | null {
  return normalizeMessageText(messageFromDetails(reinstallErrorDetails(cause)));
}

export function reinstallSecretsSignInHref(projectId: string): string {
  return `/login?next=/projects/${encodeURIComponent(projectId)}`;
}

export function reinstallSecretsFailure(
  cause: unknown,
  projectId: string,
): ReinstallSecretsFailure {
  const status = reinstallErrorStatus(cause);
  if (status === 401) {
    return {
      message:
        "GitHub needs you to sign in again before ALPHACI can reinstall this target's secrets.",
      signInHref: reinstallSecretsSignInHref(projectId),
    };
  }
  if (status === 403) {
    return {
      message: 'Only Developers and admins can reinstall deployment secrets.',
      signInHref: null,
    };
  }
  return {
    message:
      reinstallErrorServerMessage(cause) ??
      'Unable to reinstall deployment secrets. Try again in a moment.',
    signInHref: null,
  };
}
