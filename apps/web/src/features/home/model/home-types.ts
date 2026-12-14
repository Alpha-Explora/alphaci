export type {
  ProvisionedProject,
  RunGroup,
  RunOverallStatus,
  StageId,
  StageStatus,
  WorkflowHistoryItem,
} from '@/shared/api/contracts';
export type {
  DeliveryProject,
  GroupActivityItem,
  GroupSummary,
  HierarchyRepository,
  HierarchySystem,
  MyAssignedRepository,
} from '@/features/groups';
export type {
  FolderRepository,
  ProjectFolder,
  ProjectFoldersSnapshot,
} from '@/features/teams/project-folders';
export type {
  TeamQaDefectCounts,
  TeamQaLatestRun,
  TeamQaOverview,
  TeamQaProject,
  TeamQaPromotion,
  TeamQaRequirementSummary,
  TeamQaVerificationCounts,
} from '@/features/checklists';
export type { AppRole } from '@/shared/api/contracts';

import type {
  RunGroup,
  RunOverallStatus,
  StageId,
} from '@/shared/api/contracts';
import type {
  DeliveryProject,
  HierarchyRepository,
  HierarchySystem,
} from '@/features/groups';

export type SectionStatus = 'loading' | 'ready' | 'error';

export interface DeliveryPortfolioNode {
  system: HierarchySystem;
  deliveryProjects: Array<
    DeliveryProject & { repositories: HierarchyRepository[] }
  >;
}

export type ProjectTone = 'ok' | 'warn' | 'danger' | 'muted';

export type ConnectorTone = 'success' | 'danger' | 'flowing' | 'pending';

export interface WorkspaceAttentionItem {
  tone: string;
  label: string;
  detail: string;
  href: string;
}

export interface RunStats {
  sample: RunGroup[];
  successRate: number | null;
  finishedCount: number;
  successes: number;
  failures: number;
  running: number;
  worstStage: { stage: StageId; count: number } | null;
  failureStreak: number;
  outcomes: RunOverallStatus[];
}
