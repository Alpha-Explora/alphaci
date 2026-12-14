import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

import type { AppConfig } from '#kernel/config/app.config.js';
import { DatabaseModule } from '#kernel/db/database.module.js';
import { SupabaseModule } from '#kernel/db/supabase/supabase.module.js';
import {
  QA_ATTACHMENT_STORAGE,
  type QaAttachmentStoragePort,
} from './application/qa-runs/qa-attachment-storage.port';
import { PostgresQaAttachmentStorage } from './infrastructure/qa-attachment-storage.postgres';
import { PostgresQaAttachmentOrphanSweep } from './infrastructure/qa-attachment-orphan-sweep.postgres';
import { QaAttachmentOrphanSweepWorker } from './infrastructure/qa-attachment-orphan-sweep.worker';
import { QaAttachmentStorage } from './infrastructure/qa-attachment-storage';

@Module({
  imports: [DatabaseModule, SupabaseModule],
  providers: [
    QaAttachmentStorage,
    PostgresQaAttachmentStorage,
    PostgresQaAttachmentOrphanSweep,
    QaAttachmentOrphanSweepWorker,
    {
      provide: QA_ATTACHMENT_STORAGE,
      inject: [ConfigService, QaAttachmentStorage, PostgresQaAttachmentStorage],
      useFactory: (
        config: ConfigService,
        supabase: QaAttachmentStorage,
        postgres: PostgresQaAttachmentStorage,
      ): QaAttachmentStoragePort =>
        config.getOrThrow<AppConfig>('app').storage.driver === 'supabase'
          ? supabase
          : postgres,
    },
  ],
  exports: [QA_ATTACHMENT_STORAGE],
})
export class QaAttachmentStorageModule {}
