import { Global, Module } from '@nestjs/common';

import { DatabaseModule } from '#kernel/db/database.module';
import { USER_PIPELINE_FOOTPRINT } from '#kernel/ports/user-footprint.port';
import { UserPipelineFootprintRepository } from './ci/infrastructure/user-pipeline-footprint.repository';

@Global()
@Module({
  imports: [DatabaseModule],
  providers: [
    UserPipelineFootprintRepository,
    {
      provide: USER_PIPELINE_FOOTPRINT,
      useExisting: UserPipelineFootprintRepository,
    },
  ],
  exports: [USER_PIPELINE_FOOTPRINT],
})
export class PipelineLookupsModule {}
