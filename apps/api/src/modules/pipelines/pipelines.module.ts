import { Module } from '@nestjs/common';

import { CiModule } from './ci/ci.module';
import { GithubModule } from './github/github.module';
import { PipelineLookupsModule } from './pipeline-lookups.module';

@Module({
  imports: [PipelineLookupsModule, GithubModule, CiModule],
  exports: [GithubModule, CiModule],
})
export class PipelinesModule {}
