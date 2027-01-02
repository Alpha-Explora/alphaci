import { Module } from '@nestjs/common';

import { AccessDirectoryModule } from './access-directory/access-directory.module';
import { AdminModule } from './admin/admin.module';
import { AuthModule } from './auth/auth.module';
import { CapabilitiesModule } from './capabilities/capabilities.module';
import { DirectoryModule } from './directory/directory.module';
import { ApprovedGithubOrganizationsModule } from './github-organizations/approved-github-organizations.module';
import { GithubOrganizationsModule } from './github-organizations/github-organizations.module';
import { HierarchyModule } from './hierarchy/hierarchy.module';
import { HierarchyProjectLinkModule } from './hierarchy/project-link/hierarchy-project-link.module';
import { GithubRoleAccessModule } from './admin/github-role-access.module';
import { WorkspacesModule } from './workspaces/workspaces.module';
import { ProjectProvisioningModule } from '#modules/projects/project-provisioning.module.js';

@Module({
  imports: [
    AccessDirectoryModule,
    AuthModule,
    AdminModule,
    CapabilitiesModule,
    DirectoryModule,
    ApprovedGithubOrganizationsModule,
    GithubOrganizationsModule,
    WorkspacesModule,
    HierarchyModule,
    HierarchyProjectLinkModule,
    GithubRoleAccessModule,
    ProjectProvisioningModule,
  ],
  exports: [
    AccessDirectoryModule,
    AuthModule,
    AdminModule,
    CapabilitiesModule,
    DirectoryModule,
    WorkspacesModule,
    HierarchyModule,
    HierarchyProjectLinkModule,
    GithubRoleAccessModule,
    ProjectProvisioningModule,
  ],
})
export class IdentityAccessModule {}
