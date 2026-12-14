import { Global, Module } from '@nestjs/common';

import { DatabaseModule } from '#kernel/db/database.module';
import { RUNTIME_USAGE_LOOKUP } from '#kernel/ports/user-footprint.port';
import { RuntimeUsageRepository } from './infrastructure/repositories/runtime-usage.repository';

@Global()
@Module({
  imports: [DatabaseModule],
  providers: [
    RuntimeUsageRepository,
    { provide: RUNTIME_USAGE_LOOKUP, useExisting: RuntimeUsageRepository },
  ],
  exports: [RUNTIME_USAGE_LOOKUP],
})
export class RuntimeLookupsModule {}
