import type { ProjectQaRunWire } from '@/shared/api/contracts';

import { normalizeRunAutomation } from './qa-automation-rules';
import type { RepositoryAutomation } from './project-run-types';

export function automationByRepositoryFrom(
  wire: ProjectQaRunWire['automationByRepository'],
): RepositoryAutomation[] {
  return wire.map((entry) => ({
    projectId: entry.projectId,
    repoFullName: entry.repoFullName,
    automation: normalizeRunAutomation(entry.automation),
  }));
}
