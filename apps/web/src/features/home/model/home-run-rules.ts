import { projectPageHref } from './home-persona-rules';
import type {
  BranchHealthRow,
  BranchName,
  HomeScope,
  RepoRunTone,
  UatAutomationRow,
} from './home-persona-types';
import type {
  ProjectFolder,
  ProjectFoldersSnapshot,
  ProvisionedProject,
  RunGroup,
  RunOverallStatus,
} from './home-types';

export const HEALTH_BRANCHES: ReadonlyArray<BranchName> = [
  'dev',
  'uat',
  'main',
];

function repoKey(repoFullName: string): string {
  return (repoFullName || '').toLowerCase();
}

function startedAt(run: RunGroup): number {
  const time = Date.parse(run.startedAt);
  return Number.isNaN(time) ? 0 : time;
}

export function runsNewestFirst(runs: ReadonlyArray<RunGroup>): RunGroup[] {
  return [...runs].sort((a, b) => startedAt(b) - startedAt(a));
}

export function runsFailuresFirst(runs: ReadonlyArray<RunGroup>): RunGroup[] {
  const failing = runs.filter((run) => run.overallStatus === 'failure');
  return [...failing, ...runs.filter((run) => run.overallStatus !== 'failure')];
}

export function repoKeysOf(folders: ReadonlyArray<ProjectFolder>): Set<string> {
  const keys = new Set<string>();
  for (const folder of folders) {
    for (const repository of folder.repositories) {
      if (repository.repoFullName) keys.add(repoKey(repository.repoFullName));
    }
  }
  return keys;
}

export function liveRuns(
  runs: ReadonlyArray<RunGroup>,
  snapshot: ProjectFoldersSnapshot | null,
): ReadonlyArray<RunGroup> {
  if (!snapshot) return runs;
  const live = repoKeysOf(snapshot.folders);
  for (const { repoFullName } of snapshot.unfiled) {
    if (repoFullName) live.add(repoKey(repoFullName));
  }
  return runs.filter((run) => live.has(repoKey(run.repoFullName)));
}

export function runsInScope(
  runs: ReadonlyArray<RunGroup>,
  scope: HomeScope,
  scopedFolders: ReadonlyArray<ProjectFolder>,
): RunGroup[] {
  if (scope.mode !== 'mine') return [...runs];
  const keys = repoKeysOf(scopedFolders);
  return runs.filter((run) => keys.has(repoKey(run.repoFullName)));
}

const RUN_TONES: Readonly<Record<RunOverallStatus, RepoRunTone>> = {
  success: 'success',
  failure: 'failure',
  running: 'running',
  partial: 'warning',
  cancelled: 'warning',
};

export function runTone(
  run: Pick<RunGroup, 'overallStatus'> | undefined,
): RepoRunTone {
  if (!run) return 'none';
  return RUN_TONES[run.overallStatus] ?? 'none';
}

export function latestRunByRepo(
  runs: ReadonlyArray<RunGroup>,
): Map<string, RunGroup> {
  const latest = new Map<string, RunGroup>();
  for (const run of runsNewestFirst(runs)) {
    const key = repoKey(run.repoFullName);
    if (!latest.has(key)) latest.set(key, run);
  }
  return latest;
}

export function latestRunFor(
  latest: ReadonlyMap<string, RunGroup>,
  repoFullName: string | null,
): RunGroup | undefined {
  return repoFullName ? latest.get(repoKey(repoFullName)) : undefined;
}

export function repoProjectIds(
  folders: ReadonlyArray<ProjectFolder>,
  projects: ReadonlyArray<ProvisionedProject>,
): Map<string, string> {
  const ids = new Map<string, string>();
  for (const project of projects) {
    if (project.repoFullName)
      ids.set(repoKey(project.repoFullName), project.id);
  }
  for (const folder of folders) {
    for (const repository of folder.repositories) {
      if (repository.repoFullName && repository.project) {
        ids.set(repoKey(repository.repoFullName), repository.project.id);
      }
    }
  }
  return ids;
}

function repoHref(
  ids: ReadonlyMap<string, string>,
  repoFullName: string,
): string | null {
  const id = ids.get(repoKey(repoFullName));
  return id ? projectPageHref(id) : null;
}

export function failureStreak(runs: ReadonlyArray<RunGroup>): number {
  let streak = 0;
  for (const run of runs) {
    if (run.overallStatus !== 'failure') break;
    streak += 1;
  }
  return streak;
}

function repositoryNames(
  runs: ReadonlyArray<RunGroup>,
  folders: ReadonlyArray<ProjectFolder>,
): string[] {
  const names = new Map<string, string>();
  const add = (name: string | null) => {
    if (name && !names.has(repoKey(name))) names.set(repoKey(name), name);
  };
  for (const run of runs) add(run.repoFullName);
  for (const folder of folders) {
    for (const repository of folder.repositories) add(repository.repoFullName);
  }
  return [...names.values()];
}

function healthRow(
  repoFullName: string,
  runs: ReadonlyArray<RunGroup>,
  ids: ReadonlyMap<string, string>,
): BranchHealthRow {
  const own = runs.filter(
    (run) => repoKey(run.repoFullName) === repoKey(repoFullName),
  );
  const latestOn = (branch: BranchName) =>
    runTone(own.find((run) => run.branch === branch));
  return {
    repoFullName,
    cells: {
      dev: latestOn('dev'),
      uat: latestOn('uat'),
      main: latestOn('main'),
    },
    failureStreak: failureStreak(own),
    href: repoHref(ids, repoFullName),
  };
}

function failingCells(row: BranchHealthRow): number {
  return HEALTH_BRANCHES.filter((branch) => row.cells[branch] === 'failure')
    .length;
}

export function branchHealth(
  runs: ReadonlyArray<RunGroup>,
  folders: ReadonlyArray<ProjectFolder>,
  ids: ReadonlyMap<string, string>,
): BranchHealthRow[] {
  const ordered = runsNewestFirst(runs);
  return repositoryNames(ordered, folders)
    .map((name) => healthRow(name, ordered, ids))
    .sort(
      (a, b) =>
        failingCells(b) - failingCells(a) ||
        b.failureStreak - a.failureStreak ||
        a.repoFullName.localeCompare(b.repoFullName),
    );
}

export function failingBranchCount(
  rows: ReadonlyArray<BranchHealthRow>,
): number {
  return rows.reduce((sum, row) => sum + failingCells(row), 0);
}

export function uatRuns(runs: ReadonlyArray<RunGroup>): RunGroup[] {
  return runs.filter((run) => run.branch === 'uat');
}

function verifyStage(run: RunGroup) {
  return run.stages.find((stage) => stage.stage === 'verify');
}

function testsOf(run: RunGroup): UatAutomationRow['tests'] {
  const tests = verifyStage(run)?.results?.tests;
  if (!tests) return null;
  return { passed: tests.passed, failed: tests.failed, total: tests.total };
}

function uatRow(
  run: RunGroup,
  ids: ReadonlyMap<string, string>,
): UatAutomationRow {
  return {
    repoFullName: run.repoFullName,
    verify: verifyStage(run)?.status ?? 'pending',
    tests: testsOf(run),
    startedAt: run.startedAt,
    href: repoHref(ids, run.repoFullName) ?? '/runs',
  };
}

export function uatAutomationRows(
  runs: ReadonlyArray<RunGroup>,
  ids: ReadonlyMap<string, string>,
): UatAutomationRow[] {
  const rows = [...latestRunByRepo(uatRuns(runs)).values()].map((run) =>
    uatRow(run, ids),
  );
  const failing = rows.filter((row) => row.verify === 'failure');
  return [...failing, ...rows.filter((row) => row.verify !== 'failure')];
}
