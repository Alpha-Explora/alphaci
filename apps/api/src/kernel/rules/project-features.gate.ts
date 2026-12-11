import type { PlatformAppRole } from '#kernel/ports/platform-admin.port';
import type { ProjectRequirementsReadinessPort } from '#kernel/ports/project-requirements-readiness.port';
import { projectFeaturesRequired } from './persona-access.errors';
import { repositoryCreateRequiresFeature } from './persona-access.rules';

export async function assertProjectHasFeatureForRepositoryCreate(
  readiness: ProjectRequirementsReadinessPort,
  role: PlatformAppRole,
  deliveryProjectId: string | null | undefined,
): Promise<void> {
  if (!repositoryCreateRequiresFeature(role) || !deliveryProjectId) {
    return;
  }
  if (!readiness.isFeatureRuleEnabled()) {
    return;
  }
  const counts = await readiness.countActiveFeatures([deliveryProjectId]);
  if ((counts.get(deliveryProjectId) ?? 0) < 1) {
    throw projectFeaturesRequired(deliveryProjectId);
  }
}
