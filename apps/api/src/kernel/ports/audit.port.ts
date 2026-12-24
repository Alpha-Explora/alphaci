import type {
  ProjectAuditCategory,
  ProjectAuditPerson,
} from '@alphaci/api-contracts';

export interface AuditEventInput {
  workspaceId?: string | null;
  projectId?: string | null;
  actorUserId?: string | null;
  eventCode: string;
  message: string;
  metadata?: Record<string, unknown>;
}

export interface AuditEventRecord {
  id: string;
  workspaceId: string | null;
  projectId: string | null;
  actorUserId: string | null;
  eventCode: string;
  message: string;
  metadata: Record<string, unknown>;
  createdAt: string;
}

export interface ProjectAuditEventItem extends AuditEventRecord {
  actorLogin: string | null;
  scope: 'repository' | 'project' | 'github';
}

export interface ProjectAuditScope {
  projectIds: readonly string[];
  deliveryProjectId?: string | null;
}

export interface ProjectAuditFilters {
  category?: ProjectAuditCategory;
  actorId?: string;
  since?: string;
  search?: string;
  itemIds?: readonly string[];
}

export interface ProjectAuditQuery
  extends ProjectAuditScope, ProjectAuditFilters {
  limit?: number;
  before?: string | null;
}

export interface ProjectAuditPage {
  enabled: boolean;
  items: ProjectAuditEventItem[];
  next: string | null;
}

export interface ProjectEventSince {
  projectId: string;
  since: string;
}

export interface AuditQueryPort {
  listProjectEvents(query: ProjectAuditQuery): Promise<ProjectAuditPage>;
  listProjectActors(scope: ProjectAuditScope): Promise<ProjectAuditPerson[]>;
}

export interface AuditLatestEventQueryPort {
  findLatestProjectEventTimes(
    eventCode: string,
    lookups: readonly ProjectEventSince[],
  ): Promise<Map<string, string> | null>;
}

export interface AuditSecurityPort {
  recordAlwaysOn(input: AuditEventInput): Promise<void>;
}

export interface ExternalAuditEvent {
  externalId: string;
  eventCode: string;
  message: string;
  metadata: Record<string, unknown>;
  actorLogin: string | null;
  occurredAt: string;
}

export interface ExternalAuditBatch {
  projectId: string;
  workspaceId: string | null;
  events: ExternalAuditEvent[];
}

export interface GithubActivitySyncState {
  etag: string | null;
  syncedAt: string;
}

export interface AuditExternalIngestPort {
  isRecording(): boolean;
  findUnrecordedExternalIds(externalIds: string[]): Promise<Set<string>>;
  ingestExternalEvents(
    batch: ExternalAuditBatch,
  ): Promise<{ inserted: number }>;
  getGithubSyncState(
    repoFullName: string,
  ): Promise<GithubActivitySyncState | null>;
  saveGithubSyncState(
    repoFullName: string,
    state: GithubActivitySyncState,
  ): Promise<void>;
}

export interface UserActivityRow {
  id: string;
  event_code: string;
  message: string;
  created_at: string;
}

export interface UserActivityLogPort {
  listActorEvents(
    actorUserId: string,
    limit: number,
  ): Promise<UserActivityRow[]>;
  listEventsByCodePrefix(
    prefix: string,
    limit: number,
  ): Promise<UserActivityRow[]>;
}

export type GroupActivityType =
  'assignment' | 'configuration' | 'membership' | 'github';

export interface GroupActivityQuery {
  memberId?: string;
  systemId?: string;
  deliveryProjectId?: string;
  repositoryId?: string;
  activityType?: GroupActivityType;
  dateFrom?: string;
  dateTo?: string;
  cursor?: string;
  limit?: number;
}

export interface GroupActivityRow {
  id: string;
  event_code: string;
  message: string;
  actor_user_id: string | null;
  actor_login: string | null;
  metadata_json: Record<string, unknown> | string;
  created_at: string;
}

export interface GroupActivityLogPort {
  listGroupActivity(
    groupId: string,
    query: GroupActivityQuery,
  ): Promise<{ rows: GroupActivityRow[]; nextCursor: string | null }>;
}

export const AUDIT_QUERY_PORT = Symbol('AuditQueryPort');
export const USER_ACTIVITY_LOG = Symbol('UserActivityLog');
export const GROUP_ACTIVITY_LOG = Symbol('GroupActivityLog');
export const AUDIT_LATEST_EVENT_QUERY_PORT = Symbol(
  'AuditLatestEventQueryPort',
);
export const AUDIT_EXTERNAL_INGEST_PORT = Symbol('AuditExternalIngestPort');
export const AUDIT_SECURITY_PORT = Symbol('AuditSecurityPort');
