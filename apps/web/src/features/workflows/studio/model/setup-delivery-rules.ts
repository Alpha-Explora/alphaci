import type { UsageLimitItem } from '@/shared/api/contracts';
import { RENDER_VARIABLES_MISSING_MESSAGE } from './create-target-rules';
import type { HostingChoice } from './hosting-choice-rules';
import { runEveryEnvironmentOnprem } from './onprem-hosting-rules';
import type { EnvironmentDraft } from './project-environments-rules';
import { setupHostAssignmentProblems } from './setup-host-assignment-rules';
import { isProjectQuotaReached } from './setup-tab-rules';
import { formatQuotaStatus } from './workflow-studio-rules';

export const TEAM_CHOICE_MISSING_MESSAGE =
  'Choose the team this project belongs to.';

export function deliveryHostProblems(input: {
  choice: HostingChoice;
  environments: readonly EnvironmentDraft[];
  machineRowsShown: boolean;
}): (string | null)[] {
  if (input.choice !== 'onprem' || !input.machineRowsShown) {
    return input.environments.map(() => null);
  }
  return setupHostAssignmentProblems(
    runEveryEnvironmentOnprem(input.environments),
  );
}

export function firstHostProblem(
  problems: readonly (string | null)[],
): string | null {
  return problems.find((problem) => problem !== null) ?? null;
}

export function isDeliveryStepReady(input: {
  renderVariablesMissing: boolean;
  hostProblem: string | null;
}): boolean {
  return !input.renderVariablesMissing && input.hostProblem === null;
}

export function createBlockerReason(input: {
  teamChoiceMissing: boolean;
  hostProblem: string | null;
  renderVariablesMissing: boolean;
  projectBlocker: string | null;
  projectQuota: UsageLimitItem | null;
}): string | null {
  if (input.teamChoiceMissing) return TEAM_CHOICE_MISSING_MESSAGE;
  if (input.hostProblem) return input.hostProblem;
  if (input.renderVariablesMissing) return RENDER_VARIABLES_MISSING_MESSAGE;
  if (input.projectBlocker) return input.projectBlocker;
  const quota = input.projectQuota;
  if (quota && isProjectQuotaReached(quota)) {
    return 'Project quota: ' + formatQuotaStatus(quota);
  }
  return null;
}
