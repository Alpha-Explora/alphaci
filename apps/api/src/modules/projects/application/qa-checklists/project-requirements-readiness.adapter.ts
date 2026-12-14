import { Inject, Injectable } from '@nestjs/common';

import {
  DEPLOYMENT_CAPABILITY_RESOLVER,
  type CapabilityResolverPort,
} from '#kernel/composition/capability-resolver.port.js';
import type { ProjectRequirementsReadinessPort } from '#kernel/ports/project-requirements-readiness.port';
import { QaChecklistsRepository } from '../../infrastructure/qa-checklists.repository';
import { ProjectIterationsService } from './project-iterations.service';

@Injectable()
export class ProjectRequirementsReadinessAdapter implements ProjectRequirementsReadinessPort {
  constructor(
    private readonly checklists: QaChecklistsRepository,
    private readonly iterations: ProjectIterationsService,
    @Inject(DEPLOYMENT_CAPABILITY_RESOLVER)
    private readonly capabilityResolver: CapabilityResolverPort,
  ) {}

  isFeatureRuleEnabled(): boolean {
    return this.capabilityResolver.deployment().has('projects.qa-checklists');
  }

  async countActiveFeatures(
    deliveryProjectIds: readonly string[],
  ): Promise<Map<string, number>> {
    const counts = new Map<string, number>(
      deliveryProjectIds.map((id) => [id, 0]),
    );
    if (!this.isFeatureRuleEnabled() || deliveryProjectIds.length === 0) {
      return counts;
    }
    const current =
      await this.iterations.findCurrentForProjects(deliveryProjectIds);
    const active = await this.checklists.countActiveFeaturesByIteration(
      [...current.values()].map((iteration) => iteration.id),
    );
    for (const [id, count] of active) {
      counts.set(id, count);
    }
    return counts;
  }
}
