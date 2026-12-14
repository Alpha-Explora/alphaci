export interface DeliveryProjectOverviewFacts {
  developers: number;
  qa: number;
  viewerKind: 'developer' | 'qa' | null;
  repositories: Array<{ projectId: string; repoFullName: string }>;
}

export interface DeliveryProjectOverviewQuery {
  getOverviewFacts(
    deliveryProjectIds: readonly string[],
    viewerUserId: string,
  ): Promise<Map<string, DeliveryProjectOverviewFacts>>;
  listActiveMemberIds(deliveryProjectId: string): Promise<string[]>;
}

export const DELIVERY_PROJECT_OVERVIEW_QUERY = Symbol(
  'DeliveryProjectOverviewQuery',
);
