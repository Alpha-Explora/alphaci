import type { EnvOwnershipMode, UsageLimitItem } from '@/shared/api/contracts';
import type { CreateProjectFormState } from '../view-models/use-create-project-form';
import type { DeploymentProvisioningFormState } from '../view-models/use-deployment-provisioning-form';
import type { GithubInstallationsState } from '../view-models/use-github-installations';
import type { HostingChoiceState } from '../view-models/use-hosting-choice';
import type { ProjectOptionsCatalogState } from '../view-models/use-project-options-catalog';
import type { TeamProjectOptionsStatus } from '../view-models/use-team-project-options';
import type { useSetupHostSelection } from '../view-models/use-setup-host-selection';

type HostSelectionState = ReturnType<typeof useSetupHostSelection>;

export interface ProjectChoice {
  status: TeamProjectOptionsStatus;
  options: ReadonlyArray<{ id: string; label: string; disabled: boolean }>;
  selectedId: string;
  onSelect: (id: string) => void;
  onRetry: () => void;
}

export interface WizardStepProps {
  deploymentOwnershipMode: EnvOwnershipMode;
  deploymentProvisioning: DeploymentProvisioningFormState;
  envProvisioningEnabled: boolean;
  finalCreateDisabled: boolean;
  form: CreateProjectFormState;
  github: GithubInstallationsState;
  isCreatingProject: boolean;
  joinedProjectName: string | null;
  onCreateProject: () => void;
  hosting: HostingChoiceState;
  projectChoice: ProjectChoice | null;
  projectBlocker?: string | null;
  createBlocker?: string | null;
  hostProblems: readonly (string | null)[];
  hostSelection: HostSelectionState;
  projectCatalog: ProjectOptionsCatalogState;
  projectQuota: UsageLimitItem | null;
  selectedProjectKind: 'frontend' | 'backend';
}
