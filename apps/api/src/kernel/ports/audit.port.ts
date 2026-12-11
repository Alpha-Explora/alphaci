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

export interface ProjectAuditQuery {
  projectId: string;
  deliveryProjectId?: string | null;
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

export const AUDIT_QUERY_PORT = Symbol('AuditQueryPort');
export const AUDIT_LATEST_EVENT_QUERY_PORT = Symbol(
  'AuditLatestEventQueryPort',
);
export const AUDIT_EXTERNAL_INGEST_PORT = Symbol('AuditExternalIngestPort');
export const AUDIT_SECURITY_PORT = Symbol('AuditSecurityPort');
