import { createRepositoryHref } from '@/features/groups';

import {
  finishedRunsLine,
  nextSteps,
  nextStepsHint,
  projectStatusRows,
} from './home-overview-rules';
import {
  failedOrBlockedCount,
  inProgressCount,
  pendingCount,
  productionView,
  projectRunStatus,
  readyForRetestTotal,
  retestRows,
  returnedCount,
  returnedRows,
  sumOver,
  verificationRows,
  defectTotals,
} from './home-qa-rules';
import {
  foldersInScope,
  homeLinkContext,
  homeScopeFor,
  qaProjectsInScope,
  scopeFallbackLine,
} from './home-persona-rules';
import type {
  HomeLayout,
  HomeMetric,
  HomeMetricId,
  HomeScope,
  NextStep,
  PersonaDashboard,
  ProductionView,
} from './home-persona-types';
import { countLabel } from './home-label-rules';
import { computeRunStats, newProjectHref } from './home-rules';
import {
  branchHealth,
  failingBranchCount,
  latestRunByRepo,
  liveRuns,
  repoProjectIds,
  runsFailuresFirst,
  runsInScope,
  uatAutomationRows,
  uatRuns,
} from './home-run-rules';
import type {
  ProjectFolder,
  ProjectFoldersSnapshot,
  ProvisionedProject,
  RunGroup,
  RunStats,
  TeamQaOverview,
  TeamQaProject,
} from './home-types';
import { myWorkProjects, needsAttentionRows } from './home-work-rules';

const PROJECTS_HREF = '/workflows?tab=current';
const RUNS_HREF = '/runs';

export interface HomeFacts {
  scope: HomeScope;
  scopedFolders: ReadonlyArray<ProjectFolder>;
  overview: TeamQaOverview | null;
  scopedQa: ReadonlyArray<TeamQaProject>;
  runStats: RunStats;
  uatStats: RunStats;
  production: ProductionView;
  steps: ReadonlyArray<NextStep>;
  qaUnread: boolean;
  failingBranches: number;
}

type MetricValue = Omit<HomeMetric, 'id'>;

function metric(
  label: string,
  value: number | null,
  hint: string,
  href: string | null = null,
  suffix = '',
): MetricValue {
  return { label, value, suffix, href, hint };
}

function qaSum(
  facts: HomeFacts,
  pick: (project: TeamQaProject) => number,
): number | null {
  return facts.overview ? sumOver(facts.scopedQa, pick) : null;
}

function repositoryCount(folders: ReadonlyArray<ProjectFolder>): number {
  return folders.reduce((sum, folder) => sum + folder.repositories.length, 0);
}

const isOpen = (project: TeamQaProject) =>
  projectRunStatus(project) === 'open' ? 1 : 0;

const METRICS: Readonly<
  Record<HomeMetricId, (facts: HomeFacts) => MetricValue>
> = {
  repositories: (f) =>
    metric(
      'Repositories',
      repositoryCount(f.scopedFolders),
      "In the team's Projects",
      PROJECTS_HREF,
    ),
  returned: (f) =>
    metric('Returned by QA', qaSum(f, returnedCount), 'Sent back to be fixed'),
  'in-progress': (f) =>
    metric('In progress', qaSum(f, inProgressCount), 'Being worked on now'),
  running: (f) =>
    metric(
      'Running now',
      f.runStats.running,
      'Pipelines in progress',
      RUNS_HREF,
    ),
  'failing-runs': (f) =>
    metric(
      'Failed runs',
      f.runStats.failures,
      f.runStats.sample.length
        ? `In the last ${countLabel(f.runStats.sample.length, 'run', 'runs')}`
        : 'No runs yet',
      RUNS_HREF,
    ),
  'success-rate': (f) =>
    metric(
      'Success rate',
      f.runStats.successRate,
      finishedRunsLine(f.runStats),
      RUNS_HREF,
      '%',
    ),
  'in-verification': (f) =>
    metric('In verification', qaSum(f, isOpen), 'Projects QA is testing'),
  'pending-items': (f) =>
    metric('Pending items', qaSum(f, pendingCount), 'Still to be tested'),
  'failed-or-blocked': (f) =>
    metric(
      'Failed or blocked',
      qaSum(f, failedOrBlockedCount),
      'Did not pass yet',
    ),
  'ready-for-retest': (f) =>
    metric(
      'Ready for re-test',
      readyForRetestTotal(f.overview, f.scopedQa),
      'Fixed and back with QA',
    ),
  'uat-pass-rate': (f) =>
    metric(
      'UAT pass rate',
      f.uatStats.successRate,
      finishedRunsLine(f.uatStats),
      RUNS_HREF,
      '%',
    ),
  'awaiting-promotion': (f) =>
    metric(
      'Ready to ship',
      f.production.mode === 'full' ? f.production.ready.length : null,
      'Signed off by QA, not merged yet',
    ),
  'need-attention': (f) =>
    f.qaUnread && !f.steps.length
      ? metric('Need attention', null, 'QA progress did not load')
      : metric('Need attention', f.steps.length, nextStepsHint(f.steps)),
  'failing-branches': (f) =>
    metric(
      'Failing branches',
      f.failingBranches,
      f.runStats.sample.length ? 'Across dev, uat and main' : 'No runs yet',
      RUNS_HREF,
    ),
};

export function homeMetrics(
  ids: ReadonlyArray<HomeMetricId>,
  facts: HomeFacts,
): HomeMetric[] {
  return ids.map((id) => ({ id, ...METRICS[id](facts) }));
}

export function addRepositoryHref(
  snapshot: ProjectFoldersSnapshot | null,
  scope: HomeScope,
  groupId: string | null,
): string | null {
  if (!groupId || snapshot?.canCreateRepository === false) return null;
  const only = scope.projectIds.length === 1 ? scope.projectIds[0] : undefined;
  return createRepositoryHref(groupId, only);
}

export function createProjectHref(
  snapshot: ProjectFoldersSnapshot | null,
  groupId: string | null,
): string | null {
  if (snapshot?.canCreateProject === false) return null;
  return newProjectHref(groupId);
}

export interface PersonaDashboardInput {
  layout: HomeLayout;
  groupId: string | null;
  folders: ProjectFoldersSnapshot | null;
  overview: TeamQaOverview | null;
  teamRuns: ReadonlyArray<RunGroup>;
  projects: ReadonlyArray<ProvisionedProject>;
}

export function buildPersonaDashboard(
  input: PersonaDashboardInput,
): PersonaDashboard {
  const { layout, overview } = input;
  const folders = input.folders?.folders ?? [];
  const links = homeLinkContext(input.groupId ?? '', folders);
  const scope = homeScopeFor({ persona: layout.persona, folders, overview });
  const scopedFolders = foldersInScope(folders, scope);
  const scopedQa = qaProjectsInScope(overview, scope);
  const teamRuns = liveRuns(input.teamRuns, input.folders);
  const scopedRuns = runsInScope(teamRuns, scope, scopedFolders);
  const ids = repoProjectIds(folders, input.projects);
  const health = branchHealth(scopedRuns, scopedFolders, ids);
  const production = productionView(overview, links);
  const needsAttention = needsAttentionRows(
    folders,
    overview,
    layout.qa,
    links,
  );
  const steps = nextSteps({
    branchHealth: health,
    production,
    needsAttention,
    groupId: links.groupId,
    folders,
    projects: input.projects,
  });
  const runStats = computeRunStats(scopedRuns);
  const facts: HomeFacts = {
    scope,
    scopedFolders,
    overview,
    scopedQa,
    runStats,
    uatStats: computeRunStats(uatRuns(teamRuns)),
    production,
    steps,
    qaUnread: layout.qa && !overview,
    failingBranches: failingBranchCount(health),
  };
  return {
    scope,
    fallbackLine: scopeFallbackLine(layout.persona, scope),
    metrics: homeMetrics(layout.metrics, facts),
    runs:
      layout.persona === 'developer'
        ? runsFailuresFirst(scopedRuns)
        : scopedRuns,
    runStats,
    returned: returnedRows(scopedQa, links),
    myWork: myWorkProjects(
      scopedFolders,
      latestRunByRepo(scopedRuns),
      links,
      overview,
    ),
    addRepositoryHref: addRepositoryHref(input.folders, scope, input.groupId),
    verification: verificationRows(scopedQa, links),
    uatAutomation: uatAutomationRows(teamRuns, ids),
    retest: retestRows(overview, scopedQa, links),
    defects: defectTotals(scopedQa),
    branchHealth: health,
    nextSteps: steps,
    projectStatus: projectStatusRows({
      folders: scopedFolders,
      overview,
      production,
      branchHealth: health,
      links,
    }),
    createProjectHref: createProjectHref(input.folders, input.groupId),
    runProjectIds: ids,
  };
}
