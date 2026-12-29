import { projectMembersHref } from '@/features/groups';
import { driftFindingTitle } from '@/features/projects';

import { folderLandingProjectId } from '@/features/teams/project-folders';

import { countLabel, mergedLabel, signedOffLine } from './home-label-rules';
import {
  deliveryProjectHref,
  projectPageHref,
  type HomeLinkContext,
} from './home-persona-rules';
import type {
  AttentionRow,
  BarPart,
  BoardCounts,
  BranchHealthRow,
  HomeStage,
  NextStep,
  OpenRunRow,
  ProductionView,
  ProjectStatusRow,
  ReadyForProductionRow,
  RepoRunTone,
  StoryProgress,
} from './home-persona-types';
import { isReadyForProduction, liveRequirements } from './home-qa-rules';
import { RUN_STAGE_LABELS, shortRepoName } from './home-rules';
import { HEALTH_BRANCHES } from './home-run-rules';
import type {
  ProjectFolder,
  ProvisionedProject,
  RunStats,
  TeamQaOverview,
  TeamQaProject,
} from './home-types';
import { NO_DEVELOPERS_REASON, NO_FEATURES_REASON } from './home-work-rules';

function joinNames(names: ReadonlyArray<string>): string {
  if (names.length < 2) return names.join('');
  return `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
}

export function streakLabel(streak: number): string | null {
  return streak > 1 ? `Last ${streak} runs failed` : null;
}

const SHORT_REASONS: ReadonlyMap<string, string> = new Map([
  [NO_FEATURES_REASON, 'No Features'],
  [NO_DEVELOPERS_REASON, 'No Developers'],
]);

function failingStep(row: BranchHealthRow): NextStep | null {
  const failing = HEALTH_BRANCHES.filter(
    (branch) => row.cells[branch] === 'failure',
  );
  if (!failing.length) return null;
  return {
    key: `failing:${row.repoFullName}`,
    kind: 'failing',
    title: shortRepoName(row.repoFullName),
    summary: `${joinNames(failing)} failed`,
    detail: [
      `The latest run on ${joinNames(failing)} failed`,
      streakLabel(row.failureStreak),
    ]
      .filter(Boolean)
      .join(' · '),
    action: 'See what failed',
    href: row.href ? `${row.href}#pipeline` : '/runs',
  };
}

function healthSteps(
  folders: ReadonlyArray<ProjectFolder>,
  projects: ReadonlyArray<ProvisionedProject>,
): NextStep[] {
  const problems = new Map(
    projects.map((project) => [project.id, project.healthProblems ?? []]),
  );
  return folders
    .flatMap((folder) => folder.repositories)
    .flatMap(({ name, project }) => {
      const titles = (project ? (problems.get(project.id) ?? []) : []).map(
        (code) => driftFindingTitle({ code }),
      );
      if (!project || !titles.length) return [];
      return [
        {
          key: `health:${project.id}`,
          kind: 'health' as const,
          title: name,
          summary: titles.join(', '),
          detail: titles.join(' · '),
          action: 'Open Health findings',
          href: `${projectPageHref(project.id)}#settings`,
        },
      ];
    });
}

function shipStep(row: ReadyForProductionRow): NextStep {
  return {
    key: `ship:${row.deliveryProjectId}`,
    kind: 'ship',
    title: row.name,
    summary: 'Ready to ship',
    detail: `${signedOffLine(row)} · ${mergedLabel(row)}`,
    action: 'Review and merge',
    href: row.href,
  };
}

function setupStep(row: AttentionRow, groupId: string): NextStep {
  const needsFeatures = row.reasons.includes(NO_FEATURES_REASON);
  return {
    key: `setup:${row.deliveryProjectId}`,
    kind: 'setup',
    title: row.name,
    summary: row.reasons
      .map((reason) => SHORT_REASONS.get(reason) ?? reason)
      .join(', '),
    detail: row.reasons.join(' · '),
    action: needsFeatures ? 'Add Features' : 'Add Developers',
    href: needsFeatures
      ? row.href
      : projectMembersHref(groupId, row.deliveryProjectId),
  };
}

export function nextSteps(input: {
  branchHealth: ReadonlyArray<BranchHealthRow>;
  production: ProductionView;
  needsAttention: ReadonlyArray<AttentionRow>;
  groupId: string;
  folders: ReadonlyArray<ProjectFolder>;
  projects: ReadonlyArray<ProvisionedProject>;
}): NextStep[] {
  return [
    ...input.branchHealth
      .map(failingStep)
      .filter((step): step is NextStep => step !== null),
    ...healthSteps(input.folders, input.projects),
    ...input.production.ready.map(shipStep),
    ...input.needsAttention.map((row) => setupStep(row, input.groupId)),
  ];
}

const STEP_COUNT_LABELS: Readonly<Record<NextStep['kind'], string>> = {
  failing: 'failing',
  health: 'to repair',
  ship: 'to ship',
  setup: 'to set up',
};

export function nextStepsHint(steps: ReadonlyArray<NextStep>): string {
  const parts = (['failing', 'health', 'ship', 'setup'] as const)
    .map((kind) => ({
      kind,
      count: steps.filter((step) => step.kind === kind).length,
    }))
    .filter(({ count }) => count > 0)
    .map(({ kind, count }) => `${count} ${STEP_COUNT_LABELS[kind]}`);
  return parts.length ? parts.join(' · ') : 'Nothing is waiting on you';
}

function signedOffStage(project: TeamQaProject): HomeStage {
  const verdict = project.latestRun?.verdict;
  if (verdict === 'REJECTED')
    return { label: 'Changes needed', tone: 'danger' };
  if (verdict === 'CONDITIONAL')
    return { label: 'Passed with conditions', tone: 'warn' };
  if (isReadyForProduction(project))
    return { label: 'Ready to ship', tone: 'ok' };
  const { promotion } = project;
  const merged =
    promotion !== null &&
    promotion.totalRepositories > 0 &&
    promotion.mergedRepositories >= promotion.totalRepositories;
  return { label: merged ? 'Shipped' : 'Signed off', tone: 'ok' };
}

function settingUp(folder: ProjectFolder, project: TeamQaProject): boolean {
  return (
    folder.featureCount === 0 ||
    folder.repositories.length === 0 ||
    project.counts.members.developer === 0
  );
}

export function projectStage(
  folder: ProjectFolder,
  project: TeamQaProject | undefined,
): HomeStage | null {
  if (!project) return null;
  if (project.iteration?.status === 'delivered')
    return { label: 'Delivered', tone: 'ok' };
  if (project.latestRun?.status === 'signed_off')
    return signedOffStage(project);
  if (project.latestRun?.status === 'open')
    return { label: 'In QA', tone: 'running' };
  return settingUp(folder, project)
    ? { label: 'Setting up', tone: 'muted' }
    : { label: 'In development', tone: 'running' };
}

export function storyProgress(
  project: TeamQaProject | undefined,
): StoryProgress | null {
  if (!project) return null;
  const counts = liveRequirements(project)
    .filter((requirement) => requirement.kind === 'functional')
    .map((requirement) => requirement.progressCounts);
  const done = counts.reduce((sum, count) => sum + count.done, 0);
  const total = counts.reduce(
    (sum, count) => sum + count.todo + count.in_progress + count.done,
    0,
  );
  return total > 0 ? { done, total } : null;
}

function qaProblems(row: OpenRunRow | undefined): string | null {
  if (!row) return null;
  const parts = [
    row.failed ? `${row.failed} failed` : null,
    row.blocked ? `${row.blocked} blocked` : null,
  ].filter(Boolean);
  return parts.length ? parts.join(' · ') : null;
}

const repoKey = (name: string) => name.toLowerCase();

const WORST_FIRST: ReadonlyArray<RepoRunTone> = [
  'failure',
  'running',
  'warning',
  'success',
];

function worstTone(tones: ReadonlyArray<RepoRunTone>): RepoRunTone {
  return WORST_FIRST.find((tone) => tones.includes(tone)) ?? 'none';
}

export function combinedCells(
  rows: ReadonlyArray<BranchHealthRow>,
): BranchHealthRow['cells'] | null {
  const cells = {
    dev: worstTone(rows.map((row) => row.cells.dev)),
    uat: worstTone(rows.map((row) => row.cells.uat)),
    main: worstTone(rows.map((row) => row.cells.main)),
  };
  return HEALTH_BRANCHES.some((branch) => cells[branch] !== 'none')
    ? cells
    : null;
}

function boardHref(folder: ProjectFolder, links: HomeLinkContext): string {
  const landing = folderLandingProjectId(folder);
  return landing
    ? `${projectPageHref(landing)}#board`
    : deliveryProjectHref(links.groupId, folder.deliveryProjectId);
}

function statusDetail(
  folder: ProjectFolder,
  project: TeamQaProject | undefined,
  open: OpenRunRow | undefined,
): string {
  const repositories = folder.repositories.length;
  if (!repositories) return 'No repositories yet';
  const stories = storyProgress(project);
  const parts = [
    projectStage(folder, project)?.label,
    qaProblems(open),
    stories
      ? `${stories.done} of ${countLabel(stories.total, 'story', 'stories')} done`
      : null,
  ].filter(Boolean);
  return parts.length
    ? parts.join(' · ')
    : countLabel(repositories, 'repository', 'repositories');
}

function failingFirst(rows: ReadonlyArray<ProjectStatusRow>) {
  const failing = (row: ProjectStatusRow) =>
    row.cells !== null && Object.values(row.cells).includes('failure');
  return [...rows.filter(failing), ...rows.filter((row) => !failing(row))];
}

export function projectStatusRows(input: {
  folders: ReadonlyArray<ProjectFolder>;
  overview: TeamQaOverview | null;
  production: ProductionView;
  branchHealth: ReadonlyArray<BranchHealthRow>;
  links: HomeLinkContext;
}): ProjectStatusRow[] {
  const projects = new Map(
    (input.overview?.projects ?? []).map((project) => [
      project.deliveryProject.id,
      project,
    ]),
  );
  const open = new Map(
    input.production.open.map((row) => [row.deliveryProjectId, row]),
  );
  const filed = new Set<string>();
  const rows = input.folders.map((folder): ProjectStatusRow => {
    const names = new Set(
      folder.repositories.map((repository) =>
        repoKey(repository.repoFullName ?? ''),
      ),
    );
    names.forEach((name) => filed.add(name));
    const project = projects.get(folder.deliveryProjectId);
    return {
      key: folder.deliveryProjectId,
      name: folder.name,
      href: deliveryProjectHref(input.links.groupId, folder.deliveryProjectId),
      boardHref: boardHref(folder, input.links),
      board: project?.counts.board ?? null,
      detail: statusDetail(folder, project, open.get(folder.deliveryProjectId)),
      cells: combinedCells(
        input.branchHealth.filter((row) =>
          names.has(repoKey(row.repoFullName)),
        ),
      ),
    };
  });
  const rest = input.branchHealth.filter(
    (row) => !filed.has(repoKey(row.repoFullName)),
  );
  const sorted = failingFirst(rows);
  if (!rest.length) return sorted;
  return [
    ...sorted,
    {
      key: 'unfiled',
      name: 'Not in a Project',
      href: null,
      boardHref: null,
      board: null,
      detail: countLabel(rest.length, 'repository', 'repositories'),
      cells: combinedCells(rest),
    },
  ];
}

export function branchStatusRows(
  rows: ReadonlyArray<BranchHealthRow>,
): ProjectStatusRow[] {
  return rows.map((row) => ({
    key: row.repoFullName,
    name: shortRepoName(row.repoFullName),
    href: row.href,
    boardHref: null,
    board: null,
    detail: streakLabel(row.failureStreak) ?? '',
    cells: combinedCells([row]),
  }));
}

export const BOARD_LEGEND: ReadonlyArray<
  Omit<BarPart, 'value'> & { stage: keyof BoardCounts }
> = [
  { stage: 'todo', label: 'To do', tone: 'muted' },
  { stage: 'in_progress', label: 'In progress', tone: 'running' },
  { stage: 'in_qa', label: 'In QA', tone: 'warn' },
  { stage: 'done', label: 'Done', tone: 'ok' },
];

export function boardParts(board: BoardCounts): BarPart[] {
  return BOARD_LEGEND.map(({ stage, label, tone }) => ({
    label,
    tone,
    value: board[stage],
  }));
}

export interface HomeRows {
  third: number;
  few: number;
  many: number;
}

export function homeRowsFor(viewportHeight: number): HomeRows {
  if (viewportHeight < 700) return { third: 2, few: 3, many: 5 };
  if (viewportHeight < 900) return { third: 3, few: 4, many: 6 };
  return { third: 4, few: 5, many: 8 };
}

export function finishedRunsLine(
  stats: Pick<RunStats, 'successes' | 'finishedCount'>,
): string {
  if (!stats.finishedCount) return 'No finished runs yet';
  return `${stats.successes} of the last ${countLabel(stats.finishedCount, 'finished run', 'finished runs')} passed`;
}

export function runHealthLine(stats: RunStats): string {
  return [
    `${finishedRunsLine(stats)}.`,
    stats.worstStage
      ? `${RUN_STAGE_LABELS[stats.worstStage.stage]} is the stage that fails most.`
      : null,
    stats.failureStreak > 1
      ? `The last ${stats.failureStreak} runs all failed.`
      : null,
  ]
    .filter(Boolean)
    .join(' ');
}
