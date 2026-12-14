import { Module } from '@nestjs/common';

import { CiModule } from './ci/ci.module';
import { GithubModule } from './github/github.module';

@Module({
  imports: [GithubModule, CiModule],
  exports: [GithubModule, CiModule],
})
export class PipelinesModule {}
