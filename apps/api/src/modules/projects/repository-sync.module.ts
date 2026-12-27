import { Global, Module } from '@nestjs/common';

import { DatabaseModule } from '#kernel/db/database.module';
import { EventsModule } from '#kernel/events/events.module';
import { REPOSITORY_SYNC } from '#kernel/ports/repository-sync.port';
import { HierarchyProjectLinkModule } from '#modules/identity-access/hierarchy/project-link/index.js';
import { CiModule } from '#modules/pipelines/ci/ci.module.js';
import { GithubModule } from '#modules/pipelines/github/github.module.js';
import { AuditModule } from '#modules/platform-ops/audit/audit.module.js';
import { RuntimeModule } from '#modules/runtime/runtime.module.js';
import { ProjectGithubTokenResolver } from './application/github-activity/project-github-token.resolver';
import { RepositoryRenamer } from './application/repository-sync/repository-renamer';
import { RepositorySyncService } from './application/repository-sync/repository-sync.service';
import { RepositorySyncWorker } from './application/repository-sync/repository-sync.worker';
import { ProjectsRepository } from './infrastructure/projects.repository';

@Global()
@Module({
  imports: [
    DatabaseModule,
    EventsModule,
    GithubModule,
    CiModule,
    RuntimeModule,
    AuditModule,
    HierarchyProjectLinkModule,
  ],
  providers: [
    ProjectsRepository,
    ProjectGithubTokenResolver,
    RepositoryRenamer,
    RepositorySyncService,
    RepositorySyncWorker,
    { provide: REPOSITORY_SYNC, useExisting: RepositorySyncService },
  ],
  exports: [REPOSITORY_SYNC],
})
export class RepositorySyncModule {}
