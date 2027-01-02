import { Global, Module } from '@nestjs/common';

import { DatabaseModule } from '#kernel/db/database.module';
import { APPROVED_GITHUB_ORGANIZATIONS } from '#kernel/ports/approved-github-organizations.port';
import { GithubOrganizationsRepository } from './infrastructure/github-organizations.repository';

@Global()
@Module({
  imports: [DatabaseModule],
  providers: [
    GithubOrganizationsRepository,
    {
      provide: APPROVED_GITHUB_ORGANIZATIONS,
      useExisting: GithubOrganizationsRepository,
    },
  ],
  exports: [GithubOrganizationsRepository, APPROVED_GITHUB_ORGANIZATIONS],
})
export class ApprovedGithubOrganizationsModule {}
