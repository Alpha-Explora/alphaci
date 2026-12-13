export interface UserProjectRow {
  id: string;
  repo_full_name: string;
  service_name: string | null;
  status: string;
  is_example: boolean;
  created_at: string;
}

export interface UserWorkflowRow {
  id: string;
  template_name: string;
  stack: string;
  service_name: string;
  created_at: string;
}

export interface UserFailedRunRow {
  id: string;
  repo_full_name: string;
  branch: string;
  run_id: string;
  stage: string;
  status: string;
  friendly_messages: unknown;
  created_at: string;
}

export interface UserSubscriptionSummary {
  plan: string;
  planCode: string;
  status: string;
  currentPeriodEnd: string | null;
}

export interface UserProjectFootprintPort {
  countOwnedProjects(userIds: readonly string[]): Promise<Map<string, number>>;
  listOwnedProjectIds(userId: string): Promise<string[]>;
  countWorkflowUpdateRequests(projectIds: readonly string[]): Promise<number>;
  listOwnedProjects(userId: string, limit: number): Promise<UserProjectRow[]>;
  listGeneratedWorkflows(
    userId: string,
    limit: number,
  ): Promise<UserWorkflowRow[]>;
}

export interface UserPipelineFootprintPort {
  countFailedRuns(userIds: readonly string[]): Promise<Map<string, number>>;
  listFailedRuns(userId: string, limit: number): Promise<UserFailedRunRow[]>;
}

export interface UserSubscriptionLookup {
  findLatestSubscription(
    userId: string,
  ): Promise<UserSubscriptionSummary | null>;
}

export interface RuntimeUsageCounts {
  deploymentTargets: number;
  envKeys: number;
  managedTargetsByProvider: ReadonlyMap<string, number>;
}

export interface RuntimeUsageLookup {
  countProjectUsage(projectIds: readonly string[]): Promise<RuntimeUsageCounts>;
  countManagedTargets(providerId: string): Promise<number>;
}

export const USER_PROJECT_FOOTPRINT = Symbol('UserProjectFootprint');
export const USER_PIPELINE_FOOTPRINT = Symbol('UserPipelineFootprint');
export const USER_SUBSCRIPTION_LOOKUP = Symbol('UserSubscriptionLookup');
export const RUNTIME_USAGE_LOOKUP = Symbol('RuntimeUsageLookup');
