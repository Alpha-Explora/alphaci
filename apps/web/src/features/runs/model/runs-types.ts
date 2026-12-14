export type {
  FriendlyMessage,
  MessageSeverity,
  RunGroup,
  RunOverallStatus,
  RunsResponse,
  StageId,
  StageReport,
  StageStatus,
} from '@/shared/api/contracts';

import type { RunGroup, RunOverallStatus } from '@/shared/api/contracts';

export type RunsStatus = 'idle' | 'loading' | 'ready' | 'error';

export interface ProjectRunGroup {
  repoFullName: string;
  runs: RunGroup[];
  latestRun: RunGroup;
}

export interface BranchRunGroup {
  branch: string;
  runs: RunGroup[];
  latestRun: RunGroup | null;
  isPipelineBranch: boolean;
}

export interface RunsSummary {
  total: number;
  counts: Record<RunOverallStatus, number>;
  latestRun: RunGroup | null;
  needsAttention: number;
}
