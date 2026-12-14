import type { QaVerdict } from '@alphaci/api-contracts';

export type {
  QaPromotionMergeAllRepositoryResult,
  QaPromotionMergeAllResult,
  QaPromotionMergePullRequestRef,
  QaPromotionMergeResult,
  QaPromotionPullRequestRef,
  QaPromotionRun,
  QaPromotionStatus,
} from '@alphaci/api-contracts';

export const QA_PROMOTION_MERGED_EVENT = 'qa.promotion.merged';

export const QA_PROMOTION_OVERRIDE_EVENT = 'qa.promotion.override_merged';

export interface QaPromotionChecklist {
  id: string;
  name: string;
  runId: string | null;
  verdict: QaVerdict | null;
  runStatus: 'open' | 'signed_off' | null;
  approvedForHead: boolean;
}
