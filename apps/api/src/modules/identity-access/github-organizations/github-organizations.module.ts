import { Module } from '@nestjs/common';

import { SessionAuthGuard } from '#kernel/auth/session-auth.guard';
import {
  AdminModule,
  PlatformAdminGuard,
} from '#modules/identity-access/admin/index.js';
import { GithubModule } from '#modules/pipelines/github/github.module.js';
import { AuditModule } from '#modules/platform-ops/audit/audit.module.js';
import { GithubOrganizationsController } from './api/github-organizations.controller';
import { GithubOrganizationsService } from './application/github-organizations.service';
import { ApprovedGithubOrganizationsModule } from './approved-github-organizations.module';

@Module({
  imports: [
    ApprovedGithubOrganizationsModule,
    AuditModule,
    AdminModule,
    GithubModule,
  ],
  controllers: [GithubOrganizationsController],
  providers: [GithubOrganizationsService, PlatformAdminGuard, SessionAuthGuard],
})
export class GithubOrganizationsModule {}
