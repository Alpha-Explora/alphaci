import type {
  FeedbackCategory,
  FeedbackRecord,
  FeedbackStatus,
} from '@alphaci/api-contracts';

export type { FeedbackCategory, FeedbackRecord, FeedbackStatus };

export const FEEDBACK_STATUSES = [
  'open',
  'in_review',
  'resolved',
  'dismissed',
] as const satisfies readonly FeedbackStatus[];

export function isFeedbackStatus(value: string): value is FeedbackStatus {
  return (FEEDBACK_STATUSES as readonly string[]).includes(value);
}

export interface UpdateFeedbackInput {
  status?: FeedbackStatus;
  adminResponse?: string;
  respondedBy: string;
}

export interface FeedbackPort {
  listAll(status?: FeedbackStatus): Promise<FeedbackRecord[]>;
  triage(id: string, input: UpdateFeedbackInput): Promise<FeedbackRecord>;
}

export const FEEDBACK_PORT = Symbol('FEEDBACK_PORT');
