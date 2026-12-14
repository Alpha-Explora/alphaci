import { Module } from '@nestjs/common';

import { DatabaseModule } from '#kernel/db/database.module';
import {
  AUDIT_EXTERNAL_INGEST_PORT,
  AUDIT_LATEST_EVENT_QUERY_PORT,
  AUDIT_QUERY_PORT,
  AUDIT_SECURITY_PORT,
  GROUP_ACTIVITY_LOG,
  USER_ACTIVITY_LOG,
} from '#kernel/ports/audit.port';
import { ActivityLogRepository } from './infrastructure/activity-log.repository';
import { AuditEventsRepository } from './infrastructure/audit-events.repository';
import { AuditEventsService } from './application/audit-events.service';

@Module({
  imports: [DatabaseModule],
  providers: [
    AuditEventsRepository,
    AuditEventsService,
    { provide: AUDIT_QUERY_PORT, useExisting: AuditEventsService },
    {
      provide: AUDIT_LATEST_EVENT_QUERY_PORT,
      useExisting: AuditEventsService,
    },
    { provide: AUDIT_SECURITY_PORT, useExisting: AuditEventsService },
    { provide: AUDIT_EXTERNAL_INGEST_PORT, useExisting: AuditEventsService },
    ActivityLogRepository,
    { provide: USER_ACTIVITY_LOG, useExisting: ActivityLogRepository },
    { provide: GROUP_ACTIVITY_LOG, useExisting: ActivityLogRepository },
  ],
  exports: [
    AuditEventsService,
    AUDIT_QUERY_PORT,
    AUDIT_LATEST_EVENT_QUERY_PORT,
    AUDIT_SECURITY_PORT,
    AUDIT_EXTERNAL_INGEST_PORT,
    USER_ACTIVITY_LOG,
    GROUP_ACTIVITY_LOG,
  ],
})
export class AuditModule {}
