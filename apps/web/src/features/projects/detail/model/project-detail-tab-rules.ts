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

/** Every tab, in strip order. */
export const PROJECT_DETAIL_TABS: ReadonlyArray<ProjectDetailTab> = [
  'overview',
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

/**
 * The roles QA Studio is for: the QA Team, who verify the uat build against
 * the Project's requirements and sign it off, and admins. Developers read the
 * requirements and fix what QA returns (the "My QA items" list the Overview
 * summarises); they do not test in a studio.
 */
export const QA_STUDIO_ROLES: ReadonlySet<AppRole> = new Set<AppRole>([
  'qa',
  'admin',
]);

/**
 * The roles PO Studio is for: Product owners, who accept the whole system on
 * uat once QA signed it off and merge it to main, and admins.
 */
export const PO_STUDIO_ROLES: ReadonlySet<AppRole> = new Set<AppRole>([
  'lead',
  'admin',
]);

export function canOpenQaStudio(appRole: AppRole | null | undefined): boolean {
  return appRole != null && QA_STUDIO_ROLES.has(appRole);
}

export function canOpenPoStudio(appRole: AppRole | null | undefined): boolean {
  return appRole != null && PO_STUDIO_ROLES.has(appRole);
}

export type StudioTab = Extract<ProjectDetailTab, 'qa' | 'po'>;

/** QA Studio or PO Studio: the tabs whose preview controls sit in the tab row. */
export function isStudioTab(tab: ProjectDetailTab): tab is StudioTab {
  return tab === 'qa' || tab === 'po';
}

/**
 * The studio a viewer works in: the QA Team's QA Studio, a Product owner's PO
 * Studio; an admin has both and lands on QA Studio. Null for everyone else.
 *
 * Exported: notification deep links and the Pull requests tab's "merges to
 * main go through the studio" notice point the viewer at their own studio
 * (a Developer, who has none, gets the notice without the link).
 */
export function studioTabFor(
  appRole: AppRole | null | undefined,
): StudioTab | null {
  if (canOpenQaStudio(appRole)) return 'qa';
  if (canOpenPoStudio(appRole)) return 'po';
  return null;
}

/**
 * The roles that judge a Project as one product rather than as repositories:
 * the QA Team and Product owners. Their page has no FRONTEND / BACKEND switch,
 * opens on the Project's frontend, and carries its five tabs in the title row.
 *
 * Named rather than derived (`!== "member"`): a role added later gets the
 * Developer's page — more navigation, never more power — until it is listed.
 */
const PRODUCT_VIEW_ROLES: ReadonlySet<AppRole> = new Set<AppRole>([
  'qa',
  'lead',
]);

export function seesProjectAsProduct(
  appRole: AppRole | null | undefined,
): boolean {
  return appRole != null && PRODUCT_VIEW_ROLES.has(appRole);
}

/**
 * Whether the Checklists tab IS the Project's QA workspace (Requirements, QA
 * run, My QA items). True for every role, whenever the repository is filed
 * under a Project: Developers and Admins work from the same workspace the QA
 * Team and Product owners do, and nothing on the page links away to the
 * Projects page. Any other scope (no Project, or one that could not be read,
 * as on an older backend) keeps the per-repository screens; `pending` shows
 * those until the Project is known, as the tab always did.
 */
export function checklistsTabCarriesProjectQa(
  qaScopeKind: 'pending' | 'project' | 'repository',
): boolean {
  return qaScopeKind === 'project';
}

/**
 * Developers and Admins — the backend's environment-variable allow-list
 * (refusal code `ENV_VARS_LEAD_ONLY`, a legacy name) for the list/create/
 * update/delete routes, and so for the Hosting tab's Variables column. Product
 * owners (`lead`), QA Team and a session with no known role are refused, so
 * they never see that column.
 */
export { canManageEnvVars };

/**
 * Developers get the read-only "Ready for production" card on the Overview:
 * they have no studio, where Product owners (PO Studio) and the QA Team (QA
 * Studio) see it. Needs the QA
 * capability, like the card itself.
 */
export function showOverviewProductionReadiness(
  appRole: AppRole | null | undefined,
  qaChecklistsEnabled: boolean,
): boolean {
  return qaChecklistsEnabled && appRole === 'member';
}

/**
 * Team leads and Admins — the backend's `PROJECT_ROLE_FORBIDDEN` allow-list
 * for disconnecting/deleting a project (docs/design/persona-workflow.md §3, §8.1).
 *
 * Reinstalling deployment secrets used to share this list; it follows the
 * hosting rule now (`canReinstallDeploymentSecrets` below).
 */
export { canManageProjectLifecycle };

/**
 * Developers and Admins — the backend's hosting allow-list (refusal code
 * `HOSTING_LEAD_ONLY`, a legacy name) for creating, changing, syncing and
 * detaching deployment targets and for adding, verifying and removing custom
 * domains. Product owners (`lead`) and QA Team are refused. Listing stays open
 * to anyone who can see the project.
 */
export { canManageHosting };

/** Shown where a hosting mutation control would otherwise be. */
export const HOSTING_LEAD_ONLY_NOTE =
  'Developers and admins can change hosting services and custom domains.';

/** Every tab except the ones a role is never offered. */
function allTabsExcept(
  ...hidden: ReadonlyArray<ProjectDetailTab>
): ReadonlySet<ProjectDetailTab> {
  return new Set(PROJECT_DETAIL_TABS.filter((tab) => !hidden.includes(tab)));
}

/**
 * The tabs each role may be offered, before the capability flags below.
 * An allow-list: a role added later gets only the unknown-role list until it
 * is named here.
 *
 *   - Product owner (`lead`): what they own — the Overview, the Project's
 *     requirements (Checklists), PO Studio (accepting the system on uat and
 *     merging it to main), the Audit trail, the Project's History and
 *     Settings. No code, pipeline or hosting surfaces.
 *   - Developer (`member`): everything except the studios, Hosting included
 *     (they change hosting services and their variables).
 *   - QA Team (`qa`): the same tabs with QA Studio in place of PO Studio. QA
 *     checks the uat build and its UI there; code, pipeline and hosting
 *     surfaces are not theirs.
 *   - Admin: everything, both studios included.
 */
const OWNER_TABS: ReadonlySet<ProjectDetailTab> = new Set<ProjectDetailTab>([
  'overview',
  'checklists',
  'po',
  'audit',
  'history',
  'settings',
]);

const QA_TEAM_TABS: ReadonlySet<ProjectDetailTab> = new Set<ProjectDetailTab>([
  'overview',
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

/**
 * No known role (a session still resolving, or an older backend): the tabs
 * every signed-in viewer had before roles, never a role-gated one. Hosting is
 * one of them, read-only and without its Variables column
 * (`canManageEnvVars`).
 */
const UNKNOWN_ROLE_TABS: ReadonlySet<ProjectDetailTab> = allTabsExcept(
  'checklists',
  'qa',
  'po',
  'history',
);

/** The role's allow-list. */
export function projectDetailTabsForRole(
  appRole: AppRole | null | undefined,
): ReadonlySet<ProjectDetailTab> {
  if (appRole == null) return UNKNOWN_ROLE_TABS;
  return ROLE_TABS[appRole] ?? UNKNOWN_ROLE_TABS;
}

/** Checklists, the studios and the iteration History exist only with the QA checklists capability. */
const QA_CAPABILITY_TABS: ReadonlySet<ProjectDetailTab> =
  new Set<ProjectDetailTab>(['checklists', 'qa', 'po', 'history']);

/**
 * The tabs this viewer gets, in strip order: the role's allow-list
 * (`projectDetailTabsForRole`), minus Checklists and QA Studio while the
 * backend does not report `qaChecklistsEnabled`.
 */
export function visibleProjectDetailTabs(
  appRole: AppRole | null | undefined,
  flags: Readonly<{ qaChecklistsEnabled: boolean }>,
  specialAccess: readonly SpecialAccess[] = [],
): ProjectDetailTab[] {
  const allowed = new Set(projectDetailTabsForRole(appRole));
  // qa_release: a Developer also works in QA Studio, keeping every Developer tab.
  if (appRole === 'member' && specialAccess.includes('qa_release'))
    allowed.add('qa');
  return PROJECT_DETAIL_TABS.filter(
    (tab) =>
      allowed.has(tab) &&
      (flags.qaChecklistsEnabled || !QA_CAPABILITY_TABS.has(tab)),
  );
}

/**
 * The tab a deep link asks for: `/projects/:id#qa` opens QA Studio. Unknown or
 * empty hashes give null (start on Overview). Visibility is still decided by
 * `resolveVisibleTab`, so a link can never reveal a gated tab.
 */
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

/**
 * Hashes of tabs that were merged into another: the Environment tab's
 * variables live in Hosting now, so `#environment` still opens them; Pipeline
 * runs and Workflow are the Pipeline tab's two views, so `#runs` and
 * `#workflow` open it (on the view `pipelineViewFromHash` names).
 */
const TAB_HASH_ALIASES: Readonly<Record<string, ProjectDetailTab>> = {
  environment: 'hosting',
  runs: 'pipeline',
  workflow: 'pipeline',
};

/**
 * The Pipeline tab's two views: Runs (what ran; the default) and
 * Configuration (the workflow that produced the runs, once the Workflow tab).
 */
export type PipelineView = 'runs' | 'configuration';

/** `#workflow` (the retired Workflow tab) opens Configuration; any other hash, Runs. */
export function pipelineViewFromHash(
  hash: string | null | undefined,
): PipelineView {
  return hashId(hash) === 'workflow' ? 'configuration' : 'runs';
}

/**
 * Whether the Pipeline tab offers its Configuration view. Every role that had
 * Pipeline runs had Workflow too, so it follows the Pipeline tab itself; it is
 * a rule of its own so the two can part without the view changing.
 */
export function pipelineConfigurationAvailable(
  visible: ReadonlyArray<ProjectDetailTab>,
): boolean {
  return visible.includes('pipeline');
}

/** The view to show: Configuration only where it is offered, else Runs. */
export function resolvePipelineView(
  view: PipelineView,
  configurationAvailable: boolean,
): PipelineView {
  return view === 'configuration' && configurationAvailable
    ? 'configuration'
    : 'runs';
}

/** What the Hosting tab should bring into view when it opens. */
export type HostingFocus = 'variables';

/**
 * `#environment` (the retired Environment tab) opens Hosting on Production
 * with its Variables card in view; any other hash asks for nothing.
 */
export function hostingFocusFromHash(
  hash: string | null | undefined,
): HostingFocus | null {
  return hashId(hash) === 'environment' ? 'variables' : null;
}

/**
 * `/projects/:id?branch=uat#commits` opens the Commits tab on that branch.
 * The branch only counts with the `#commits` hash; anything else is null (the
 * server's default branch).
 */
export function commitsBranchFromUrl(
  hash: string | null | undefined,
  search: string | null | undefined,
): string | null {
  if (tabFromHash(hash) !== 'commits' || !search) return null;
  const branch = new URLSearchParams(search).get('branch')?.trim();
  return branch ? branch : null;
}

/**
 * A notification deep-link asks the Overview to scroll to and briefly
 * highlight the "My QA items" card: `?focus=my-qa-items`. Read once at mount
 * from `location.search` (mirrors `tabFromHash` above) rather than
 * `useSearchParams`, so this VM does not force the route into dynamic
 * rendering just to read one query flag.
 */
export function shouldHighlightMyQaItems(
  search: string | null | undefined,
): boolean {
  if (!search) return false;
  return new URLSearchParams(search).get('focus') === 'my-qa-items';
}

/** Each studio's counterpart: a link to one lands a viewer without it on the other. */
const OTHER_STUDIO: Readonly<Partial<Record<ProjectDetailTab, StudioTab>>> = {
  qa: 'po',
  po: 'qa',
};

/**
 * The selected tab, or Overview when the selection is not (or no longer)
 * visible. A studio the viewer lacks opens their own studio instead: links
 * written before PO Studio (`#qa` from a notification, a report's "back to
 * QA Studio", the Projects explorer) still bring a Product owner to theirs.
 */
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

/** Reported results: read while the Pipeline tab shows Runs. */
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

/** Workflow settings: read while the Pipeline tab shows Configuration. */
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

/** Shown in place of the update-PR button for roles the backend refuses (QA). */
export const UPDATE_PR_ROLE_NOTE =
  'A Developer, Product owner or admin can open the workflow update pull request.';

/** The backend targets dev, else uat — never main. */
export const UPDATE_PR_TARGET_NOTE =
  'Opens a pull request into dev (or uat when there is no dev branch).';

/**
 * Whether this viewer can be sent to the update pull request (the Pipeline
 * tab's Configuration view)
 * from elsewhere (the Browser tests card): `open` when they can create it,
 * `role` when the feature is there but their role cannot (say
 * UPDATE_PR_ROLE_NOTE instead), `unavailable` when the deployment or project
 * does not offer the update pull request at all.
 */
export type WorkflowUpdateAccess = 'open' | 'role' | 'unavailable';

export function workflowUpdateAccess(input: {
  appRole: AppRole | null | undefined;
  /** Whether the Pipeline tab offers this viewer Configuration (the old Workflow tab). */
  workflowTabVisible: boolean;
  updatePrEnabled: boolean;
  settingsPreviewEnabled: boolean;
  /** The project overview's `capabilities.workflowSettings`; undefined until it loads. */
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

/**
 * A target's Render environment name, when it is one the editor offers. The
 * API sends it as an open string, since a provider plugin may store its own.
 */
export function renderEnvironmentNameOf(
  value: string | null | undefined,
): EnvEnvironment | null {
  return RENDER_ENVIRONMENT_NAMES.find((name) => name === value) ?? null;
}

/**
 * An update or sync answer without the links the target already had: update
 * and sync return the target's summary, so keep the links that are known.
 */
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

/* ── Reinstall deployment secrets ────────────────────────────────────────── */

/**
 * Reinstalling a target's secrets follows the hosting rule (Developers and
 * Admins, `canManageHosting`), as the backend does; Product owners and QA
 * Team never see the button.
 */
export function canReinstallDeploymentSecrets(
  appRole: AppRole | null | undefined,
): boolean {
  return canManageHosting(appRole);
}

export function reinstallSecretsLabel(reinstalling: boolean): string {
  if (reinstalling) return 'Reinstalling…';
  return 'Reinstall deployment secrets';
}

/** Every string value in a loosely-typed record, in insertion order. */
function stringValues(
  record: Record<string, unknown> | null | undefined,
): string[] {
  if (!record) return [];
  return Object.values(record).filter(
    (value): value is string =>
      typeof value === 'string' && value.trim().length > 0,
  );
}

/**
 * The secret and variable names the server (re)wrote, read defensively: a
 * response missing either field still renders a calm confirmation instead of
 * throwing.
 */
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
  /** Set only for a 401: where the "Sign in again" link should point. */
  signInHref: string | null;
}

function reinstallErrorStatus(cause: unknown): number | null {
  const status = (cause as { status?: unknown } | null | undefined)?.status;
  return typeof status === 'number' ? status : null;
}

function reinstallErrorDetails(cause: unknown): unknown {
  return (cause as { details?: unknown } | null | undefined)?.details;
}

/** The raw `message` a JSON error body carries — a string, a validator array, or absent. */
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

/** Where "Sign in again" goes: login, then back to this project. */
export function reinstallSecretsSignInHref(projectId: string): string {
  return `/login?next=/projects/${encodeURIComponent(projectId)}`;
}

/**
 * What to show for a failed reinstall. 401 means the stored GitHub token is
 * gone or stale (the server's own message says as much) — surfaced with a
 * sign-in link rather than the raw server text. 403 is the role gate itself
 * somehow being wrong (stale UI). Anything else, including 400, shows the
 * server's own reason (e.g. "vercel has no CI secrets to reinstall...").
 */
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
