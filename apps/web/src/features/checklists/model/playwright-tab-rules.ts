import type {
  QaAutomatedItemResult,
  QaAutomatedSource,
  QaAutomatedStatus,
  QaAutomationStage,
  QaRunAutomationResult,
  QaStageResult,
  QaTestFailure,
} from './qa-automation-types';
import {
  automatedBadgeLabel,
  automatedStatusTone,
  hasStageResults,
  dispatchFailureLine,
  normalizeAutomatedResult,
  normalizeRunAutomation,
  unlinkedSentence,
  verifySettledSince,
} from './qa-automation-rules';
import { repoShortName } from './project-run-rules';
import type {
  ProjectDispatchResult,
  ProjectQaRun,
  RepositoryAutomation,
} from './project-run-types';
import type { QaTone } from './qa-run-rules';
import type { QaRun } from './qa-run-types';

export type StudioColumnTab = 'checklist' | 'playwright';

export const STUDIO_COLUMN_TABS: ReadonlyArray<StudioColumnTab> = [
  'checklist',
  'playwright',
];

export function studioColumnTabKey(studio: 'qa' | 'po'): string {
  return `alphaci.${studio}-studio.column-tab`;
}

export function resolveStudioColumnTab(stored: string | null): StudioColumnTab {
  return stored === 'playwright' ? 'playwright' : 'checklist';
}

export interface PlaywrightRepository {
  key: string;
  projectId: string | null;
  name: string;
  repoFullName: string | null;
  covers: string[];
  branch: string;
  commitSha: string | null;
  automation: QaRunAutomationResult;
  checks: RepositoryRef[];
}

export interface RepositoryRef {
  projectId: string;
  repoFullName: string;
}

export interface PlaywrightItemRow {
  id: string;
  title: string;
  group: string | null;
  test: string | null;
  status: QaAutomatedStatus;
  source: QaAutomatedSource | null;
  stage: QaAutomationStage | null;
  label: string;
  tone: QaTone;
  inferred: boolean;
  failure: QaTestFailure | null;
  note: string | null;
}

export interface PlaywrightResults {
  supported: boolean;
  repositories: PlaywrightRepository[];
  items: PlaywrightItemRow[];
}

export const PROJECT_RUN_BRANCH = 'uat';

export const MERGED_RESULTS_NAME = 'All repositories';

const STATUS_ORDER: Record<QaAutomatedStatus, number> = {
  failed: 0,
  unknown: 1,
  unlinked: 2,
  not_run: 3,
  passed: 4,
};

interface ItemSource {
  id: string;
  title: string;
  group: string | null;
  testIdentifier: string | null;
  result: QaAutomatedItemResult | null;
}

export function playwrightItemRows(
  items: ReadonlyArray<ItemSource>,
): PlaywrightItemRow[] {
  return items
    .flatMap((item) => (item.result ? [{ item, result: item.result }] : []))
    .map(({ item, result }, index) => ({
      index,
      row: {
        id: item.id,
        title: item.title,
        group: item.group,
        test: result.matchedSpec ?? item.testIdentifier,
        status: result.status,
        source: result.source,
        stage: result.stage,
        label: automatedBadgeLabel(result.status, result.inferred),
        tone: automatedStatusTone(result.status),
        inferred: result.status === 'passed' && result.inferred,
        failure: result.status === 'failed' ? result.failure : null,
        note: result.status === 'unlinked' ? unlinkedSentence(result) : null,
      },
    }))
    .sort(
      (a, b) =>
        STATUS_ORDER[a.row.status] - STATUS_ORDER[b.row.status] ||
        a.index - b.index,
    )
    .map(({ row }) => row);
}

function capturedHead(run: ProjectQaRun, projectId: string): string | null {
  return (
    run.repositories.find((head) => head.projectId === projectId)?.runSha ??
    null
  );
}

function perRepository(
  run: ProjectQaRun,
  entry: RepositoryAutomation,
): PlaywrightRepository {
  return {
    key: entry.projectId,
    projectId: entry.projectId,
    name: repoShortName(entry.repoFullName),
    repoFullName: entry.repoFullName,
    covers: [],
    branch: PROJECT_RUN_BRANCH,
    commitSha: capturedHead(run, entry.projectId),
    automation: entry.automation,
    checks: [{ projectId: entry.projectId, repoFullName: entry.repoFullName }],
  };
}

function merged(
  run: ProjectQaRun,
  automation: QaRunAutomationResult,
): PlaywrightRepository {
  return {
    key: 'merged',
    projectId: null,
    name: MERGED_RESULTS_NAME,
    repoFullName: null,
    covers: run.repositories.map((head) => repoShortName(head.repoFullName)),
    branch: PROJECT_RUN_BRANCH,
    commitSha: null,
    automation,
    checks: run.repositories.map((head) => ({
      projectId: head.projectId,
      repoFullName: head.repoFullName,
    })),
  };
}

export function projectPlaywrightResults(run: ProjectQaRun): PlaywrightResults {
  const byRepository = run.automationByRepository ?? [];
  let repositories: PlaywrightRepository[] = [];
  if (byRepository.length > 0)
    repositories = byRepository.map((entry) => perRepository(run, entry));
  else if (run.automation) repositories = [merged(run, run.automation)];
  return {
    supported: run.automation !== null || run.automationByRepository !== null,
    repositories,
    items: playwrightItemRows(
      run.items.map((item) => ({
        id: item.id,
        title: item.title,
        group: item.requirementName,
        testIdentifier: item.testIdentifier,
        result: item.automated,
      })),
    ),
  };
}

export function repositoryPlaywrightResults(
  run: QaRun,
  repository: { projectId: string; repoFullName: string | null },
): PlaywrightResults {
  const name = repository.repoFullName
    ? repoShortName(repository.repoFullName)
    : 'This repository';
  return {
    supported: run.automation !== undefined,
    repositories: [
      {
        key: repository.projectId,
        projectId: repository.projectId,
        name,
        repoFullName: repository.repoFullName,
        covers: [],
        branch: run.branch,
        commitSha: run.commitSha,
        automation: normalizeRunAutomation(run.automation),
        checks: [
          {
            projectId: repository.projectId,
            repoFullName: repository.repoFullName ?? name,
          },
        ],
      },
    ],
    items: playwrightItemRows(
      run.items.map((item) => ({
        id: item.id,
        title: item.title,
        group: null,
        testIdentifier: item.testIdentifier,
        result: normalizeAutomatedResult(item.automated),
      })),
    ),
  };
}

export type PlaywrightPanelState =
  'loading' | 'no-run' | 'unsupported' | 'results';

export function playwrightPanelState(input: {
  ready: boolean;
  results: PlaywrightResults | null;
}): PlaywrightPanelState {
  if (!input.ready) return 'loading';
  if (!input.results) return 'no-run';
  return input.results.supported ? 'results' : 'unsupported';
}

export const UNSUPPORTED_TEXT = "This server doesn't report automated results.";

export const NO_RUN_TITLE = 'No QA run yet';

export function noRunText(project: boolean): string {
  return project
    ? "Playwright results attach to the Project's QA testing. Once it starts (in the Checklist tab), each repository's results on uat appear here."
    : 'Playwright results attach to a QA run. Once one starts (in the Checklist tab), its results appear here.';
}

export function notRunText(branch: string): string {
  return `Playwright hasn't run on ${branch} yet`;
}

export function repositoryHasResults(
  repository: Pick<PlaywrightRepository, 'automation'>,
): boolean {
  return hasStageResults(repository.automation);
}

export function namesList(names: ReadonlyArray<string>): string {
  if (names.length <= 1) return names[0] ?? '';
  return `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
}

export function mergedNote(covers: ReadonlyArray<string>): string | null {
  if (covers.length === 0) return null;
  return `Combined for ${namesList(covers)}: the first report of each stage.`;
}

export type PlaywrightTabTone = 'running' | 'failed' | 'passed' | 'none';

export interface PlaywrightTabStatus {
  text: string | null;
  spoken: string | null;
  tone: PlaywrightTabTone;
}

const NO_STATUS: PlaywrightTabStatus = {
  text: null,
  spoken: null,
  tone: 'none',
};

function verifyStages(results: PlaywrightResults | null): QaStageResult[] {
  return (results?.repositories ?? [])
    .map((repository) => repository.automation.verify)
    .filter((stage): stage is QaStageResult => stage !== null);
}

function summedCounts(
  stages: ReadonlyArray<QaStageResult>,
): { passed: number; total: number } | null {
  let passed = 0;
  let total = 0;
  for (const stage of stages) {
    const tests = stage.tests;
    if (!tests || tests.passed === null || tests.total === null) return null;
    passed += tests.passed;
    total += tests.total;
  }
  return { passed, total };
}

function countsStatus(
  counts: { passed: number; total: number },
  failing: boolean,
): PlaywrightTabStatus {
  return {
    text: `${String(counts.passed)}/${String(counts.total)}`,
    spoken: `${String(counts.passed)} of ${String(counts.total)} browser tests passed`,
    tone: failing || counts.passed < counts.total ? 'failed' : 'passed',
  };
}

export function playwrightTabStatus(
  results: PlaywrightResults | null,
): PlaywrightTabStatus {
  const stages = verifyStages(results);
  if (stages.length === 0) return NO_STATUS;
  if (stages.some((stage) => stage.status === 'running')) {
    return {
      text: 'running',
      spoken: 'Playwright is running',
      tone: 'running',
    };
  }
  const failing = stages.some((stage) => stage.status === 'failure');
  const counts = summedCounts(stages);
  if (counts && counts.total > 0) return countsStatus(counts, failing);
  if (failing)
    return {
      text: 'failing',
      spoken: 'Playwright tests are failing',
      tone: 'failed',
    };
  if (stages.some((stage) => stage.status === 'success')) {
    return {
      text: 'passed',
      spoken: 'Playwright tests passed',
      tone: 'passed',
    };
  }
  return NO_STATUS;
}

export function projectDispatchConfirmation(
  result: ProjectDispatchResult,
): string | null {
  if (result.dispatched.length === 0) return null;
  const names = namesList(
    result.dispatched.map((entry) => repoShortName(entry.repoFullName)),
  );
  const ref = result.dispatched[0].ref ?? PROJECT_RUN_BRANCH;
  return `Playwright started on ${ref} in ${names}. Results appear here when the runs report.`;
}

export function projectDispatchWarning(
  result: ProjectDispatchResult,
): string | null {
  const moved = result.dispatched
    .filter((entry) => entry.targetsRunCommit === false)
    .map((entry) => repoShortName(entry.repoFullName));
  const parts: string[] = [];
  if (moved.length > 0) {
    parts.push(
      `uat moved in ${namesList(moved)} since this run started — those results attach to the newer commit, not this run. Start a new Project run to verify it.`,
    );
  }
  return parts.length > 0 ? parts.join(' ') : null;
}

export function projectDispatchFailures(
  result: ProjectDispatchResult,
): string[] {
  return result.failed.map((failure) =>
    dispatchFailureLine(failure.repoFullName, failure.message),
  );
}

export function projectVerifySettledSince(
  run: ProjectQaRun,
  projectIds: ReadonlyArray<string>,
  sinceMs: number,
): boolean {
  const byRepository = run.automationByRepository ?? [];
  if (byRepository.length === 0)
    return run.automation ? verifySettledSince(run.automation, sinceMs) : false;
  const watched = byRepository.filter(
    (entry) => projectIds.length === 0 || projectIds.includes(entry.projectId),
  );
  return (
    watched.length > 0 &&
    watched.every((entry) => verifySettledSince(entry.automation, sinceMs))
  );
}
