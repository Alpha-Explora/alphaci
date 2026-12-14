import { Global, Module } from '@nestjs/common';

import { DatabaseModule } from '#kernel/db/database.module';
import { APP_ROLE_LOOKUP } from '#kernel/ports/app-role.port';
import { PROJECT_VISIBILITY_LOOKUP } from '#kernel/ports/project-visibility.port';
import { ProjectsRepository } from './infrastructure/projects.repository';

@Global()
@Module({
  imports: [DatabaseModule],
  providers: [
    ProjectsRepository,
    {
      provide: PROJECT_VISIBILITY_LOOKUP,
      useExisting: ProjectsRepository,
    },
    {
      provide: APP_ROLE_LOOKUP,
      useExisting: ProjectsRepository,
    },
  ],
  exports: [PROJECT_VISIBILITY_LOOKUP, APP_ROLE_LOOKUP],
})
export class ProjectVisibilityModule {}
