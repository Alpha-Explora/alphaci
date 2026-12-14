import { Global, Module } from '@nestjs/common';

import { DatabaseModule } from '#kernel/db/database.module';
import { ACCESS_DIRECTORY } from '#kernel/ports/access-directory.port';
import { APP_ROLE_LOOKUP } from '#kernel/ports/app-role.port';
import { AccessDirectoryRepository } from './access-directory.repository';
import { AccessDirectoryService } from './access-directory.service';

@Global()
@Module({
  imports: [DatabaseModule],
  providers: [
    AccessDirectoryRepository,
    AccessDirectoryService,
    { provide: ACCESS_DIRECTORY, useExisting: AccessDirectoryService },
    { provide: APP_ROLE_LOOKUP, useExisting: AccessDirectoryService },
  ],
  exports: [ACCESS_DIRECTORY, APP_ROLE_LOOKUP],
})
export class AccessDirectoryModule {}
