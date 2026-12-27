'use client';

import './setup-wizard.css';

import { useState } from 'react';
import { motion } from 'framer-motion';

import type {
  CreateProjectResult,
  DiscoverExistingRepoResponse,
  EnvOwnershipMode,
  SetupProjectResponse,
  WorkspaceSummary,
} from '@/shared/api/contracts';
import { healthyHosts } from '@/features/hosts';
import type { CreateProjectFormState } from '../view-models/use-create-project-form';
import type { DeploymentProvisioningFormState } from '../view-models/use-deployment-provisioning-form';
import type { GithubInstallationsState } from '../view-models/use-github-installations';
import type { HostingChoiceState } from '../view-models/use-hosting-choice';
import type { ProjectOptionsCatalogState } from '../view-models/use-project-options-catalog';
import { useProjectUsage } from '../view-models/use-project-usage';
import { useSetupHostSelection } from '../view-models/use-setup-host-selection';
import {
  canSelectWizardStep,
  countWorkspaces,
  filterEnforcedOrgRepos,
  findProjectQuota,
  hasNoLinkedRepos,
  inferSingleProjectKind,
  isAutomationStepReady,
  isBlueprintReady,
  isCreateDisabled,
  isExistingDiscoverDisabled,
  isExistingSetupDisabled,
  isFinalCreateDisabled,
  isExistingSetupMode,
  isGenerateDisabled,
  isProjectChoiceMissing,
  isProjectQuotaReached,
  isRepositoryStepReady,
  nextWizardStep,
  offersExistingMode,
  teamChoiceState,
  wizardStepReadyFlags,
} from '../model/setup-tab-rules';
import { REPOSITORY_CREATE_ROLE_NOTE } from '../model/role-gate-rules';
import { renderVariablesBlockingFor } from '../model/hosting-choice-rules';
import {
  createBlockerReason,
  deliveryHostProblems,
  firstHostProblem,
  isDeliveryStepReady,
} from '../model/setup-delivery-rules';
import type { ProjectChoice } from './setup-wizard-props';
import { ExistingRepoSetupPanel } from './existing-repo-setup-panel';
import { NewRepoWizard, RepositoryCreationProgress } from './new-repo-wizard';
import { SetupModeToggle } from './setup-mode-toggle';
import { SetupResultPanel } from './setup-result-panel';
import { CatalogLoadingNotice, SetupTabHeader } from './setup-tab-header';
import { WIZARD_STEPS } from './setup-tab-shared';
import { SetupTeamScope } from './setup-team-scope';
import { GenerateYamlLink } from './setup-wizard-automation';

interface WorkflowSetupTabProps {
  canCreateRepositories: boolean;
  createResult: CreateProjectResult | null;
  creationScope: 'choose-team' | 'in-team';
  workspaces?: WorkspaceSummary[] | null;
  selectedWorkspaceId?: string | null;
  onChangeWorkspace?: (workspaceId: string | null) => void;
  projectKnown: boolean;
  onClearProject: (() => void) | null;
  targetProjectLabel?: string | null;
  joinedProjectName?: string | null;
  projectChoice: ProjectChoice | null;
  projectBlocker?: string | null;
  existingRepoAllowed: boolean;
  deploymentOwnershipMode: EnvOwnershipMode;
  deploymentProvisioning: DeploymentProvisioningFormState;
  envProvisioningEnabled: boolean;
  hosting: HostingChoiceState;
  existingRepoBaseBranch: string;
  existingRepoDiscovery: DiscoverExistingRepoResponse | null;
  existingRepoFullName: string;
  existingRepoResult: SetupProjectResponse | null;
  form: CreateProjectFormState;
  github: GithubInstallationsState;
  isCreatingProject: boolean;
  isDiscoveringExistingRepo: boolean;
  isSettingUpExistingRepo: boolean;
  setupMode: 'new' | 'existing';
  onChangeExistingRepoBaseBranch: (value: string) => void;
  onChangeExistingRepoFullName: (value: string) => void;
  onChangeSetupMode: (value: 'new' | 'existing') => void;
  onCreateProject: () => void;
  onDiscoverExistingRepo: () => void;
  onGenerateWorkflow: () => void;
  onSetupExistingRepo: () => void;
  onViewProject: () => void;
  projectCatalog: ProjectOptionsCatalogState;
  reducedMotion: boolean;
}

const REPOSITORY_STEP_INDEX = 1;

function setupTabEnter(reducedMotion: boolean) {
  if (reducedMotion) {
    return false;
  }
  return { opacity: 0, y: 16 };
}

function InlineSetupResult({
  createResult,
  existingRepoResult,
  onViewProject,
}: Readonly<{
  createResult: CreateProjectResult | null;
  existingRepoResult: SetupProjectResponse | null;
  onViewProject: () => void;
}>) {
  if (!createResult && !existingRepoResult) {
    return null;
  }
  return (
    <div className="cp-inline-result">
      <SetupResultPanel
        existingRepoResult={existingRepoResult}
        setupResult={createResult}
        onViewProject={onViewProject}
      />
    </div>
  );
}

export function WorkflowSetupTab({
  canCreateRepositories,
  createResult,
  deploymentOwnershipMode,
  creationScope,
  workspaces,
  selectedWorkspaceId,
  onChangeWorkspace,
  projectKnown,
  onClearProject,
  targetProjectLabel,
  joinedProjectName = null,
  projectChoice,
  projectBlocker = null,
  existingRepoAllowed,
  deploymentProvisioning,
  envProvisioningEnabled,
  hosting,
  existingRepoBaseBranch,
  existingRepoDiscovery,
  existingRepoFullName,
  existingRepoResult,
  form,
  github,
  isCreatingProject,
  isDiscoveringExistingRepo,
  isSettingUpExistingRepo,
  setupMode,
  onChangeExistingRepoBaseBranch,
  onChangeExistingRepoFullName,
  onChangeSetupMode,
  onCreateProject,
  onDiscoverExistingRepo,
  onGenerateWorkflow,
  onSetupExistingRepo,
  onViewProject,
  projectCatalog,
  reducedMotion,
}: Readonly<WorkflowSetupTabProps>) {
  const usageItems = useProjectUsage();
  const hostSelection = useSetupHostSelection({
    enabled: hosting.choice === 'onprem',
  });
  const [activeWizardStep, setActiveWizardStep] = useState(0);
  const [furthestWizardStep, setFurthestWizardStep] = useState(0);
  const existingModeOffered = offersExistingMode(
    existingRepoAllowed,
    projectCatalog.enforcedOrg,
  );
  const isExistingMode = isExistingSetupMode(setupMode, existingModeOffered);
  const projectQuota = findProjectQuota(usageItems);
  const projectQuotaReached = isProjectQuotaReached(projectQuota);
  const hasSelectedProjectType = Boolean(projectCatalog.selectedProjectType);
  const renderVariablesMissing = renderVariablesBlockingFor({
    choice: hosting.choice,
    provisioningOffered: envProvisioningEnabled,
    missing: deploymentProvisioning.hostedRenderVariablesMissing,
  });
  const createDisabled = isCreateDisabled({
    isCreatingProject,
    projectQuotaReached,
    loadingProjectOptions: projectCatalog.loadingProjectOptions,
    renderVariablesMissing,
    repoName: form.repoName,
    isMicroservicesShape: projectCatalog.isMicroservicesShape,
    isMultiRepoShape: projectCatalog.isMultiRepoShape,
    hasSelectedProjectType,
  });
  const generateDisabled = isGenerateDisabled({
    isCreatingProject,
    isDiscoveringExistingRepo,
    isSettingUpExistingRepo,
    loadingProjectOptions: projectCatalog.loadingProjectOptions,
    hasSelectedProjectType,
    serviceName: form.serviceName,
    repoName: form.repoName,
  });
  const existingDiscoverDisabled = isExistingDiscoverDisabled({
    isDiscoveringExistingRepo,
    isSettingUpExistingRepo,
    loadingProjectOptions: projectCatalog.loadingProjectOptions,
    existingRepoFullName,
  });
  const existingSetupDisabled = isExistingSetupDisabled({
    isDiscoveringExistingRepo,
    isSettingUpExistingRepo,
    loadingProjectOptions: projectCatalog.loadingProjectOptions,
    existingRepoFullName,
    hasSelectedProjectType,
    projectName: form.projectName,
    projectNameServerError: form.projectNameError,
  });
  const enforcedOrgLinkedRepos = filterEnforcedOrgRepos(
    github.linkedRepos,
    projectCatalog.enforcedOrg,
  );
  const noLinkedRepos = hasNoLinkedRepos({
    isExistingMode,
    linkedReposLoaded: github.linkedReposLoaded,
    loadingLinkedRepos: github.loadingLinkedRepos,
    linkedRepoCount: enforcedOrgLinkedRepos.length,
  });
  const selectedProjectKind = inferSingleProjectKind({
    selectedProjectTypeKind: projectCatalog.selectedProjectType?.kind,
    selectedProjectTypeId: projectCatalog.selectedProjectTypeId,
  });
  const team = teamChoiceState({
    creationScope,
    workspaceCount: countWorkspaces(workspaces),
    selectedWorkspaceId,
    projectKnown,
  });
  const hostProblems = deliveryHostProblems({
    choice: hosting.choice,
    environments: form.environments,
    machineRowsShown: healthyHosts(hostSelection.hosts).length > 0,
  });
  const hostProblem = firstHostProblem(hostProblems);
  const createBlocker = createBlockerReason({
    teamChoiceMissing: team.teamChoiceMissing,
    hostProblem,
    renderVariablesMissing,
    projectBlocker,
    projectQuota,
  });
  const wizardStepReady = wizardStepReadyFlags({
    blueprint: isBlueprintReady({
      selectedRepoShapeId: projectCatalog.selectedRepoShapeId,
      isMicroservicesShape: projectCatalog.isMicroservicesShape,
      isMultiRepoShape: projectCatalog.isMultiRepoShape,
      backendProjectTypeId: form.backendProjectTypeId,
      frontendProjectTypeId: form.frontendProjectTypeId,
      hasSelectedProjectType,
    }),
    repository: isRepositoryStepReady({
      projectName: joinedProjectName === null ? form.projectName : null,
      projectNameServerError: form.projectNameError,
      projectChoiceMissing:
        isProjectChoiceMissing(projectChoice) || projectBlocker !== null,
      repoName: form.repoName,
      isMicroservicesShape: projectCatalog.isMicroservicesShape,
      isMultiRepoShape: projectCatalog.isMultiRepoShape,
    }),
    automation: isAutomationStepReady(form.nodeVersion),
    delivery: isDeliveryStepReady({ renderVariablesMissing, hostProblem }),
    createReady: !createDisabled,
  });
  const finalCreateDisabled = isFinalCreateDisabled({
    createDisabled,
    teamChoiceMissing: team.teamChoiceMissing,
    priorStepsReady: wizardStepReady.slice(0, 4).every(Boolean),
  });

  const [seenProjectNameError, setSeenProjectNameError] = useState<
    string | null
  >(null);
  if (form.projectNameError !== seenProjectNameError) {
    setSeenProjectNameError(form.projectNameError);
    if (form.projectNameError && !isExistingMode) {
      setActiveWizardStep(REPOSITORY_STEP_INDEX);
    }
  }

  function goToWizardStep(step: number) {
    if (!canSelectWizardStep(step, furthestWizardStep, wizardStepReady)) {
      return;
    }
    setActiveWizardStep(step);
  }

  function goToNextWizardStep() {
    if (!wizardStepReady[activeWizardStep]) {
      return;
    }
    const nextStep = nextWizardStep(activeWizardStep, WIZARD_STEPS.length);
    setFurthestWizardStep((current) => Math.max(current, nextStep));
    setActiveWizardStep(nextStep);
  }

  function goToPreviousWizardStep() {
    setActiveWizardStep((current) => Math.max(0, current - 1));
  }

  if (!canCreateRepositories) {
    return (
      <section
        className="create-project-layout"
        id="workflow-panel-setup"
        aria-label="Create project"
      >
        <div className="create-project-main">
          <p className="env-empty-state" role="status">
            {REPOSITORY_CREATE_ROLE_NOTE}
          </p>
        </div>
      </section>
    );
  }

  return (
    <motion.section
      className="create-project-layout"
      id="workflow-panel-setup"
      aria-label="Create project"
      initial={setupTabEnter(reducedMotion)}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4, ease: [0.25, 0.46, 0.45, 0.94] }}
    >
      <div className="create-project-main">
        <SetupTabHeader
          showTitle={creationScope === 'in-team'}
          form={form}
          isExistingMode={isExistingMode}
          projectCatalog={projectCatalog}
        />
        <SetupTeamScope
          creationScope={creationScope}
          isExistingMode={isExistingMode}
          onChangeWorkspace={onChangeWorkspace}
          selectedWorkspaceId={selectedWorkspaceId}
          workspaces={workspaces}
          projectKnown={projectKnown}
          onClearProject={onClearProject}
          targetProjectLabel={targetProjectLabel}
        />
        <CatalogLoadingNotice loading={projectCatalog.loadingProjectOptions} />
        <RepositoryCreationProgress
          activeStep={activeWizardStep}
          furthestStep={furthestWizardStep}
          isExistingMode={isExistingMode}
          ready={wizardStepReady}
          onSelect={goToWizardStep}
        />
        <SetupModeToggle
          allowed={existingModeOffered}
          setupMode={setupMode}
          onChangeSetupMode={onChangeSetupMode}
        />
        <ExistingRepoSetupPanel
          enforcedOrgLinkedRepos={enforcedOrgLinkedRepos}
          existingDiscoverDisabled={existingDiscoverDisabled}
          existingRepoBaseBranch={existingRepoBaseBranch}
          existingRepoDiscovery={existingRepoDiscovery}
          existingRepoFullName={existingRepoFullName}
          existingSetupDisabled={existingSetupDisabled}
          isDiscoveringExistingRepo={isDiscoveringExistingRepo}
          isExistingMode={isExistingMode}
          isSettingUpExistingRepo={isSettingUpExistingRepo}
          loadingLinkedRepos={github.loadingLinkedRepos}
          noLinkedRepos={noLinkedRepos}
          onChangeExistingRepoBaseBranch={onChangeExistingRepoBaseBranch}
          onChangeExistingRepoFullName={onChangeExistingRepoFullName}
          onChangeProjectName={form.setProjectName}
          onDiscoverExistingRepo={onDiscoverExistingRepo}
          onRetryLinkedRepos={github.loadLinkedRepos}
          onSetupExistingRepo={onSetupExistingRepo}
          projectName={form.projectName}
          projectNameError={form.projectNameError}
        />
        <NewRepoWizard
          activeWizardStep={activeWizardStep}
          deploymentOwnershipMode={deploymentOwnershipMode}
          deploymentProvisioning={deploymentProvisioning}
          envProvisioningEnabled={envProvisioningEnabled}
          hosting={hosting}
          finalCreateDisabled={finalCreateDisabled}
          form={form}
          github={github}
          isCreatingProject={isCreatingProject}
          isExistingMode={isExistingMode}
          joinedProjectName={joinedProjectName}
          projectChoice={projectChoice}
          projectBlocker={projectBlocker}
          createBlocker={createBlocker}
          hostProblems={hostProblems}
          hostSelection={hostSelection}
          onBack={goToPreviousWizardStep}
          onCreateProject={onCreateProject}
          onNext={goToNextWizardStep}
          projectCatalog={projectCatalog}
          projectQuota={projectQuota}
          reducedMotion={reducedMotion}
          selectedProjectKind={selectedProjectKind}
          wizardStepReady={wizardStepReady}
        />
        <GenerateYamlLink
          activeWizardStep={activeWizardStep}
          generateDisabled={generateDisabled}
          isCreatingProject={isCreatingProject}
          isExistingMode={isExistingMode}
          onGenerateWorkflow={onGenerateWorkflow}
        />
        <InlineSetupResult
          createResult={createResult}
          existingRepoResult={existingRepoResult}
          onViewProject={onViewProject}
        />
      </div>
    </motion.section>
  );
}
