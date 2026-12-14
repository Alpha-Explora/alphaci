import type { PreviewSurface } from '@alphaci/api-contracts';

import type { DeploymentSlot } from '#kernel/ports/deployment-runtime.port';

export function resolvePreviewSurface(
  slot: DeploymentSlot | null,
  logsAvailable: boolean,
): PreviewSurface {
  return slot === 'backend' && logsAvailable ? 'logs' : 'page';
}
