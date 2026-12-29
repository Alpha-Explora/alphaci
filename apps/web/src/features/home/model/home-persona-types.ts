import type { RunGroup, StageStatus } from '@/shared/api/contracts';
import type {
  QaRunStatus,
  QaVerdict,
  TeamQaDefectCounts,
  TeamQaVerificationCounts,
} from '@/features/checklists';

import type { RunStats, SectionStatus, TeamQaProject } from './home-types';

export type HomePersona = 'team' | 'developer' | 'qa' | 'product-owner';

export type HomeMetricId =
  | 'repositories'
  | 'returned'
  | 'in-progress'
  | 'running'
  | 'failing-runs'
  | 'success-rate'
  | 'in-verification'
  | 'pending-items'
  | 'failed-or-blocked'
  | 'ready-for-retest'
  | 'uat-pass-rate'
  | 'awaiting-promotion'
  | 'need-attention'
  | 'failing-branches';

export type HomeBlockId =
  | 'returned-by-qa'
  | 'scoped-runs'
  | 'my-work'
  | 'projects-in-verification'
  | 'uat-automation'
  | 'ready-for-retest'
  | 'defects'
  | 'branch-health'
  | 'board'
  | 'next-steps'
  | 'project-status'
  | 'latest-runs';

export interface HomeDataNeeds {
  history: boolean;
  workspace: boolean;
  folders: boolean;
  qaOverview: boolean;
}

export interface HomeLayout {
  persona: HomePersona;
  qa: boolean;
  metrics: readonly HomeMetricId[];
  main: readonly HomeBlockId[];
  side: readonly HomeBlockId[];
  needs: HomeDataNeeds;
}

export type HomeSectionKey = 'projects' | 'runs' | 'folders' | 'qaOverview';

export type HomeSectionStates = Record<
  HomeSectionKey,
  { status: SectionStatus; error: string | null }
>;

export interface HomeBlockState {
  loading: boolean;
  error: string | null;
}

export type HomeScopeMode = 'mine' | 'fallback' | 'team';

export interface HomeScope {
  mode: HomeScopeMode;
  projectIds: readonly string[];
}

export interface HomeMetric {
  id: HomeMetricId;
  label: string;
  value: number | null;
  suffix: string;
  href: string | null;
  hint: string;
}

export type RepoRunTone =
  'success' | 'failure' | 'running' | 'warning' | 'none';

export interface ReturnedRow {
  deliveryProjectId: string;
  name: string;
  returned: number;
  defects: TeamQaDefectCounts;
  href: string;
}

export interface MyWorkRepository {
  repositoryId: string;
  name: string;
  href: string | null;
  tone: RepoRunTone;
  branch: string | null;
}

export interface MyWorkProject {
  deliveryProjectId: string;
  name: string;
  href: string;
  repositories: MyWorkRepository[];
  waiting: string | null;
}

export interface VerificationRow {
  deliveryProjectId: string;
  name: string;
  status: QaRunStatus;
  verdict: QaVerdict | null;
  counts: TeamQaVerificationCounts;
  href: string;
}

export interface RetestRow {
  deliveryProjectId: string;
  name: string;
  ready: number;
  href: string;
}

export interface UatAutomationRow {
  repoFullName: string;
  verify: StageStatus;
  tests: { passed: number; failed: number; total: number } | null;
  startedAt: string;
  href: string;
}

export interface ReadyForProductionRow {
  deliveryProjectId: string;
  name: string;
  verdict: QaVerdict;
  signedOffBy: string | null;
  signedOffAt: string | null;
  mergedRepositories: number;
  totalRepositories: number;
  href: string;
}

export interface OpenRunRow {
  deliveryProjectId: string;
  name: string;
  failed: number;
  blocked: number;
  href: string;
}

export interface ProductionView {
  mode: 'full' | 'unavailable';
  ready: ReadyForProductionRow[];
  open: OpenRunRow[];
}

export type BranchName = 'dev' | 'uat' | 'main';

export interface BranchHealthRow {
  repoFullName: string;
  cells: Record<BranchName, RepoRunTone>;
  failureStreak: number;
  href: string | null;
}

export interface AttentionRow {
  deliveryProjectId: string;
  name: string;
  reasons: string[];
  href: string;
}

export interface NextStep {
  key: string;
  kind: 'failing' | 'health' | 'ship' | 'setup';
  title: string;
  summary: string;
  detail: string;
  action: string;
  href: string;
}

export interface HomeStage {
  label: string;
  tone: 'ok' | 'warn' | 'danger' | 'running' | 'muted';
}

export interface StoryProgress {
  done: number;
  total: number;
}

export type BoardCounts = TeamQaProject['counts']['board'];

export interface ProjectStatusRow {
  key: string;
  name: string;
  href: string | null;
  boardHref: string | null;
  detail: string;
  board: BoardCounts | null;
  cells: BranchHealthRow['cells'] | null;
}

export interface BarPart {
  label: string;
  value: number;
  tone: HomeStage['tone'];
}

export interface PersonaDashboard {
  scope: HomeScope;
  fallbackLine: string | null;
  metrics: HomeMetric[];
  runs: RunGroup[];
  runStats: RunStats;
  returned: ReturnedRow[];
  myWork: MyWorkProject[];
  addRepositoryHref: string | null;
  verification: VerificationRow[];
  uatAutomation: UatAutomationRow[];
  retest: RetestRow[] | null;
  defects: TeamQaDefectCounts;
  branchHealth: BranchHealthRow[];
  nextSteps: NextStep[];
  projectStatus: ProjectStatusRow[];
  createProjectHref: string | null;
  runProjectIds: ReadonlyMap<string, string>;
}
