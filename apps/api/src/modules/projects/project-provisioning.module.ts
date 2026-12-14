import { Global, Module } from '@nestjs/common';

import { DELIVERY_PROJECT_REPOSITORY_PROVISIONING } from '#kernel/ports/delivery-project-repository-provisioning.port';
import { DELIVERY_PROJECT_DATA_CLEANUP } from '#kernel/ports/delivery-project-data-cleanup.port';
import { PROJECT_LIFECYCLE_PORT } from '#kernel/ports/project-lifecycle.port';
import { PROJECT_LOOKUP } from '#kernel/ports/project-lookup.port';
import { PROJECT_REQUIREMENTS_READINESS } from '#kernel/ports/project-requirements-readiness.port';
import { WORKSPACE_DATA_CLEANUP } from '#kernel/ports/workspace-data-cleanup.port';
import { DeliveryProjectRepositoryProvisioningAdapter } from './application/lifecycle/delivery-project-repository-provisioning.adapter';
import { ProjectLifecyclePortAdapter } from './application/lifecycle/project-lifecycle-port.adapter';
import { ProjectProvisioningService } from './application/lifecycle/project-provisioning.service';
import { ProjectRequirementsReadinessAdapter } from './application/qa-checklists/project-requirements-readiness.adapter';
import { QaChecklistsModule } from './application/qa-checklists/qa-checklists.module';
import { QaChecklistsService } from './application/qa-checklists/qa-checklists.service';
import { QaRequirementsService } from './application/qa-checklists/qa-requirements.service';
import { QaRunsModule } from './application/qa-runs/qa-runs.module';
import { ProjectsModule } from './projects.module';

@Global()
@Module({
  imports: [ProjectsModule, QaChecklistsModule, QaRunsModule],
  providers: [
    {
      provide: PROJECT_LOOKUP,
      useExisting: ProjectProvisioningService,
    },
    {
      provide: WORKSPACE_DATA_CLEANUP,
      useExisting: QaChecklistsService,
    },
    {
      provide: DELIVERY_PROJECT_DATA_CLEANUP,
      useExisting: QaRequirementsService,
    },
    {
      provide: PROJECT_REQUIREMENTS_READINESS,
      useExisting: ProjectRequirementsReadinessAdapter,
    },
    {
      provide: PROJECT_LIFECYCLE_PORT,
      useExisting: ProjectLifecyclePortAdapter,
    },
    {
      provide: DELIVERY_PROJECT_REPOSITORY_PROVISIONING,
      useExisting: DeliveryProjectRepositoryProvisioningAdapter,
    },
  ],
  exports: [
    PROJECT_LOOKUP,
    WORKSPACE_DATA_CLEANUP,
    DELIVERY_PROJECT_DATA_CLEANUP,
    PROJECT_REQUIREMENTS_READINESS,
    PROJECT_LIFECYCLE_PORT,
    DELIVERY_PROJECT_REPOSITORY_PROVISIONING,
  ],
})
export class ProjectProvisioningModule {}
