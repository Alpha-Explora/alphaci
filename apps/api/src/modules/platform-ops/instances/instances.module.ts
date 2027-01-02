import { Module } from '@nestjs/common';

import { DatabaseModule } from '#kernel/db/database.module';
import { INSTANCES_PORT } from '#kernel/ports/instances.port';
import { AuditModule } from '../audit/audit.module';
import { InstanceCheckWorker } from './application/instance-check.worker';
import { InstancesService } from './application/instances.service';
import { InstanceHealthClient } from './infrastructure/instance-health.client';
import { InstancesRepository } from './infrastructure/instances.repository';

@Module({
  imports: [DatabaseModule, AuditModule],
  providers: [
    InstancesRepository,
    InstanceHealthClient,
    InstancesService,
    InstanceCheckWorker,
    { provide: INSTANCES_PORT, useExisting: InstancesService },
  ],
  exports: [INSTANCES_PORT],
})
export class InstancesModule {}
