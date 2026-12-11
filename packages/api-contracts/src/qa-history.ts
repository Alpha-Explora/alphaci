export interface QaHistoryEvent {
  id: string;
  createdAt: string;
  iterationId: string;
  iterationNumber: number;
  runId: string | null;
  itemId: string | null;
  title: string;
  requirementName: string;
  actorLogin: string | null;
  type: string;
  fromStatus: string | null;
  toStatus: string | null;
  payload: Record<string, unknown>;
}

export interface QaHistoryPage {
  events: QaHistoryEvent[];
  nextCursor: string | null;
}
