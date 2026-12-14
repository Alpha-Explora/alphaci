'use client';

import { useEffect, useState } from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';

import {
  discoverExistingRepo,
  generateWorkflow,
} from '@/features/workflows/data';
import { createProject, setupProject } from '@/features/projects/data';
import type {
  CreateProjectResult,
  DiscoverExistingRepoResponse,
  SetupProjectResponse,
  WorkspaceSummary,
} from '@/shared/api/contracts';

import { getMyWorkspaces } from '@/features/workspace/data';

import { useCapabilities } from '@/features/capabilities/current';
import { repositoryRequiresProject } from '@/features/groups';
import { useCreateProjectForm } from './use-create-project-form';
import { useGithubInstallations } from './use-github-installations';
import { useOnpremHosting } from './use-onprem-hosting';
import { useProjectOptionsCatalog } from './use-project-options-catalog';
import { useProvisionedProjects } from './use-provisioned-projects';
import { useWorkflowCatalog } from './use-workflow-catalog';
import { useWorkflowHistory } from './use-workflow-history';
import { useOnboardingTour } from './use-onboarding-tour';
import { useCurrentProjectsTour } from './use-current-projects-tour';
import { useCreateTarget } from './use-create-target';
import { useTeamProjectOptions } from './use-team-project-options';
import { useWizardHosting } from './use-wizard-hosting';
import { roleGateErrorMessage } from '../model/role-gate-rules';
import { ALWAYS_ON_TESTS } from '../model/create-project-payload';
import {
  createRepositoryBlocker,
  preselectedWorkspaceId,
  projectChoiceEntries,
  projectFeaturesBlocker,
  scopeCreatePayload,
} from '../model/create-target-rules';
import {
  formatApiError,
  searchWithoutTab,
  type WorkflowView,
} from '../model/workflow-studio-rules';
import {
  PROJECT_NAME_TAKEN_MESSAGE,
  isProjectNameTakenError,
  projectNameForRequest,
} from '../model/project-name-rules';
import {
  buildGenerateWorkflowPayload,
  buildSetupExistingRepoPayload,
  existingRepoFiling,
} from '../model/studio-command-payloads';

export function useWorkflowStudioViewModel(options: {
  guest: boolean;
  session: import('@/features/auth/session').AuthSession | null | undefined;
  onboardingCompleted?: boolean;
}) {
  const { guest, session, onboardingCompleted } = options;

  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const initialView: WorkflowView =
    searchParams.get('tab') === 'setup' ? 'setup' : 'current';
  const [activeView, setActiveView] = useState<WorkflowView>(initialView);

  const [isCreatingProject, setIsCreatingProject] = useState(false);
  const [isDiscoveringExistingRepo, setIsDiscoveringExistingRepo] =
    useState(false);
  const [isSettingUpExistingRepo, setIsSettingUpExistingRepo] = useState(false);
  const [createResult, setCreateResult] = useState<CreateProjectResult | null>(
    null,
  );
  const [existingRepoDiscovery, setExistingRepoDiscovery] =
    useState<DiscoverExistingRepoResponse | null>(null);
  const [existingRepoResult, setExistingRepoResult] =
    useState<SetupProjectResponse | null>(null);
  const [setupMode, setSetupMode] = useState<'new' | 'existing'>(() =>
    searchParams.get('mode') === 'existing' ? 'existing' : 'new',
  );
  const [existingRepoFullName, setExistingRepoFullName] = useState('');
  const [existingRepoBaseBranch, setExistingRepoBaseBranch] = useState('');
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [workspaces, setWorkspaces] = useState<WorkspaceSummary[] | null>(null);
  const [selectedCreateWorkspaceId, setSelectedCreateWorkspaceId] = useState<
    string | null
  >(null);

  const createTarget = useCreateTarget({
    guest,
    workspaces,
    selectedWorkspaceId: selectedCreateWorkspaceId,
    selectWorkspace: setSelectedCreateWorkspaceId,
    openSetup: () => setActiveView('setup'),
  });
  const linkedGroupId = createTarget.initialGroupId;
  const createWorkspaceId = createTarget.workspaceId;

  const appRole = session?.appRole;
  const requiresProject = !guest && repositoryRequiresProject(appRole);
  const asksForProject =
    requiresProject && createTarget.linkedProjectName === null;
  const {
    deploymentOwnershipMode,
    envProvisioningEnabled,
    qaChecklistsEnabled,
  } = useCapabilities();
  const teamProjects = useTeamProjectOptions({
    groupId: createWorkspaceId,
    enabled: requiresProject && activeView === 'setup',
    featureRuleOn: qaChecklistsEnabled,
  });
  const featuresBlocker = projectFeaturesBlocker(
    createTarget.deliveryProjectIdFor(createWorkspaceId),
    teamProjects.options,
    appRole,
  );

  const catalog = useWorkflowCatalog();
  const projectCatalog = useProjectOptionsCatalog();
  const history = useWorkflowHistory(setStatusMessage);
  const projects = useProvisionedProjects(setStatusMessage);
  const createForm = useCreateProjectForm();
  const github = useGithubInstallations(setStatusMessage, () => undefined);
  const onpremHosting = useOnpremHosting({
    guest,
    open: activeView === 'setup',
  });
  const wizardHosting = useWizardHosting({
    createForm,
    envProvisioningEnabled,
    onpremHosting,
    projectCatalog,
  });
  const { deploymentProvisioning, hosting, renderVariablesMissing } =
    wizardHosting;

  const { startTour } = useOnboardingTour({
    session: session ?? null,
    guest,
    isSetupTabActive: activeView === 'setup',
    onboardingCompleted,
  });

  const { startTour: startCurrentProjectsTour } = useCurrentProjectsTour({
    session: session ?? null,
    guest,
    isCurrentTabActive: activeView === 'current',
    onboardingCompleted,
  });

  useEffect(() => {
    if (guest) return;
    let active = true;
    void getMyWorkspaces()
      .then((response) => {
        if (!active) return;
        setWorkspaces(response.items);
        setSelectedCreateWorkspaceId((current) =>
          preselectedWorkspaceId(current, linkedGroupId, response.items),
        );
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [guest, linkedGroupId]);

  function showProjects() {
    setActiveView('current');
    if (searchParams.get('tab') === null) return;
    const search = searchWithoutTab(searchParams.toString());
    router.replace(search ? `${pathname}?${search}` : pathname, {
      scroll: false,
    });
  }

  function openIndividualSetup() {
    setActiveView('setup');
  }

  async function handleCreateProject(
    selectedGroupId?: string,
    onComplete?: () => void,
  ) {
    const workspaceId = selectedGroupId ?? createWorkspaceId ?? undefined;
    const deliveryProjectId = createTarget.deliveryProjectIdFor(workspaceId);
    const blocker = createRepositoryBlocker({
      renderVariablesMissing,
      requiresProject,
      deliveryProjectId,
      featuresBlocker: projectFeaturesBlocker(
        deliveryProjectId,
        teamProjects.options,
        appRole,
      ),
    });
    if (blocker) {
      setStatusMessage(blocker);
      return;
    }

    const payloadResult = createForm.buildPayload({
      projectName: projectNameForRequest(
        createForm.projectName,
        deliveryProjectId,
      ),
      isMicroservicesShape: projectCatalog.isMicroservicesShape,
      isMultiRepoShape: projectCatalog.isMultiRepoShape,
      repoShapeId: projectCatalog.selectedRepoShapeId,
      projectTypeId: projectCatalog.selectedProjectTypeId,
      workflowRecipeId: projectCatalog.selectedWorkflowRecipeId,
      tests: ALWAYS_ON_TESTS,
      ...wizardHosting.createFields(),
    });

    if (!payloadResult.ok) {
      setStatusMessage(payloadResult.message);
      return;
    }

    setIsCreatingProject(true);
    createForm.setProjectNameError(null);
    setStatusMessage(
      'Creating GitHub repository, branches, and committing workflow...',
    );

    try {
      const requestPayload = scopeCreatePayload(
        payloadResult.payload,
        workspaceId,
        deliveryProjectId,
      );
      const response = await createProject(requestPayload);

      const outputFileName =
        response.workflowPath.split('/').at(-1) ?? response.workflowPath;

      const result: CreateProjectResult = {
        hostAssignments: response.hostAssignments,
        hostAssignmentError: response.hostAssignmentError,
        id: response.id,
        repoFullName: response.repoFullName,
        repoUrl: response.repoUrl,
        status: response.status,
        workflowPath: response.workflowPath,
        workflowFiles: response.workflowFiles,
        outputFileName,
        githubCommitSha: response.githubCommitSha,
        githubCommitUrl: response.githubCommitUrl,
        projectTypeId: response.projectTypeId,
        workflowRecipeId: response.workflowRecipeId,
        branchesCreated: response.branchesCreated,
        additionalWorkflowPaths: response.additionalWorkflowPaths,
        secondaryRepoFullName: response.secondaryRepoFullName,
        secondaryRepoUrl: response.secondaryRepoUrl,
        secondaryProjectId: response.secondaryProjectId,
        secondaryRepoError: response.secondaryRepoError,
        deploymentProvisioning: response.deploymentProvisioning,
      };

      setCreateResult(result);
      projects.prependCreateResult(response, requestPayload);
      void projects.loadProjects(true);
      showProjects();
      onComplete?.();
      setStatusMessage(
        `Repository "${response.repoFullName}" created. Workflow committed to ${response.workflowPath}.`,
      );
    } catch (error) {
      if (isProjectNameTakenError(error)) {
        createForm.setProjectNameError(PROJECT_NAME_TAKEN_MESSAGE);
        setStatusMessage(PROJECT_NAME_TAKEN_MESSAGE);
      } else {
        setStatusMessage(
          roleGateErrorMessage(error, 'Project creation failed'),
        );
      }
    } finally {
      setIsCreatingProject(false);
    }
  }

  async function handleDiscoverExistingRepo() {
    const repoFullName = existingRepoFullName.trim();
    if (!repoFullName) {
      setStatusMessage('Choose a linked repository before discovery.');
      return;
    }

    setIsDiscoveringExistingRepo(true);
    setStatusMessage(
      `Scanning ${repoFullName} for a matching workflow recipe...`,
    );

    try {
      const baseBranch = existingRepoBaseBranch.trim();
      const response = await discoverExistingRepo({
        repoFullName,
        ...(baseBranch ? { baseBranch } : {}),
      });

      setExistingRepoDiscovery(response);
      setCreateResult(null);

      if (response.detectedProjectTypeId) {
        projectCatalog.setSelectedProjectTypeId(response.detectedProjectTypeId);
      }
      if (response.recommendedWorkflowRecipeId) {
        projectCatalog.setSelectedWorkflowRecipeId(
          response.recommendedWorkflowRecipeId,
        );
      }
      if (response.serviceName) {
        createForm.setServiceName(response.serviceName);
      }
      if (response.servicePath) {
        createForm.setServicePath(response.servicePath);
      }

      const detected =
        response.detectedProjectTypeId ?? 'manual selection required';
      setStatusMessage(
        `Discovery complete for ${repoFullName}. Detected: ${detected}.`,
      );
    } catch (error) {
      setStatusMessage(
        roleGateErrorMessage(error, 'Repository discovery failed'),
      );
    } finally {
      setIsDiscoveringExistingRepo(false);
    }
  }

  async function handleSetupExistingRepo() {
    const repoFullName = existingRepoFullName.trim();
    if (!repoFullName) {
      setStatusMessage('Choose a linked repository before setting up CI/CD.');
      return;
    }
    if (!projectCatalog.selectedProjectTypeId) {
      setStatusMessage('Choose a project type before setting up CI/CD.');
      return;
    }

    const workspaceId = createWorkspaceId ?? undefined;
    const deliveryProjectId = createTarget.deliveryProjectIdFor(workspaceId);
    const filing = existingRepoFiling({
      deliveryProjectId,
      projectName: createForm.projectName,
      blocker: createRepositoryBlocker({
        renderVariablesMissing: false,
        requiresProject,
        deliveryProjectId,
        featuresBlocker: projectFeaturesBlocker(
          deliveryProjectId,
          teamProjects.options,
          appRole,
        ),
      }),
    });
    if (!filing.ok) {
      setStatusMessage(filing.message);
      return;
    }
    const projectName = filing.projectName;

    const payload = scopeCreatePayload(
      buildSetupExistingRepoPayload({
        projectName,
        repoFullName,
        selectedProjectTypeId: projectCatalog.selectedProjectTypeId,
        selectedWorkflowRecipeId: projectCatalog.selectedWorkflowRecipeId,
        recipesForSelectedProject: projectCatalog.recipesForSelectedProject,
        serviceName: createForm.serviceName,
        discoveredServiceName: existingRepoDiscovery?.serviceName,
        servicePath: createForm.servicePath,
        discoveredServicePath: existingRepoDiscovery?.servicePath,
        nodeVersion: createForm.nodeVersion,
        coverageThreshold: createForm.coverageThreshold,
        outputFileName: createForm.outputFileName,
        deploymentProvisioning: deploymentProvisioning.payload,
      }),
      workspaceId,
      deliveryProjectId,
    );

    setIsSettingUpExistingRepo(true);
    createForm.setProjectNameError(null);
    setStatusMessage(`Committing CI/CD workflow to ${repoFullName}...`);

    try {
      const response = await setupProject(payload);

      setExistingRepoResult(response);
      setCreateResult(null);
      projects.prependSetupResult(response, payload);
      void projects.loadProjects(true);
      showProjects();
      setStatusMessage(
        `CI/CD added to "${response.repoFullName}". Workflow committed to ${response.workflowPath}.`,
      );
    } catch (error) {
      if (isProjectNameTakenError(error)) {
        createForm.setProjectNameError(PROJECT_NAME_TAKEN_MESSAGE);
        setStatusMessage(PROJECT_NAME_TAKEN_MESSAGE);
      } else {
        setStatusMessage(
          roleGateErrorMessage(error, 'Existing repository setup failed'),
        );
      }
    } finally {
      setIsSettingUpExistingRepo(false);
    }
  }

  async function handleGenerateWorkflow() {
    const payloadResult = buildGenerateWorkflowPayload({
      serviceName: createForm.serviceName,
      repoName: createForm.repoName,
      selectedTemplateId: catalog.selectedTemplate?.id,
      allTemplates: catalog.allTemplates,
      selectedProjectTypeId: projectCatalog.selectedProjectType?.id,
      servicePath: createForm.servicePath,
      nodeVersion: createForm.nodeVersion,
      coverageThreshold: createForm.coverageThreshold,
    });
    if (!payloadResult.ok) {
      setStatusMessage(payloadResult.message);
      return;
    }

    setIsCreatingProject(true);
    setStatusMessage('Generating workflow YAML...');

    try {
      await generateWorkflow(payloadResult.payload);
      await history.loadHistory(true);
      showProjects();
      setStatusMessage(
        `Workflow generated for "${payloadResult.payload.serviceName}". Copy or download it from the Generated YAML History section.`,
      );
    } catch (error) {
      setStatusMessage(formatApiError(error, 'Workflow generation failed'));
    } finally {
      setIsCreatingProject(false);
    }
  }

  return {
    activeView,
    statusMessage,
    isCreatingProject,
    isDiscoveringExistingRepo,
    isSettingUpExistingRepo,
    createResult,
    existingRepoDiscovery,
    existingRepoResult,
    setupMode,
    setSetupMode,
    existingRepoFullName,
    setExistingRepoFullName,
    existingRepoBaseBranch,
    setExistingRepoBaseBranch,
    workspaces,
    selectedCreateWorkspaceId,
    setSelectedCreateWorkspaceId,
    createWorkspaceId,
    projectKnown: createTarget.projectKnown,
    clearChosenProject: chosenProjectClearer(createTarget),
    targetProjectLabel: createTarget.label,
    joinedProjectName: createTarget.joinedProjectName,
    projectBlocker: featuresBlocker,
    projectChoice: asksForProject
      ? {
          status: teamProjects.status,
          options: projectChoiceEntries(teamProjects.options, appRole),
          selectedId: createTarget.chosenProjectId ?? '',
          onSelect: (id: string) =>
            createTarget.chooseProject(
              teamProjects.options.find((option) => option.id === id) ?? null,
            ),
          onRetry: teamProjects.retry,
        }
      : null,
    showProjects,
    openIndividualSetup,
    handleCreateProject,
    handleDiscoverExistingRepo,
    handleSetupExistingRepo,
    handleGenerateWorkflow,
    catalog,
    projectCatalog,
    history,
    projects,
    createForm,
    deploymentProvisioning,
    deploymentOwnershipMode,
    envProvisioningEnabled,
    onpremHosting,
    hosting,
    github,
    startTour,
    startCurrentProjectsTour,
  };
}

function chosenProjectClearer(createTarget: {
  projectChosen: boolean;
  chooseProject: (option: null) => void;
}): (() => void) | null {
  return createTarget.projectChosen
    ? () => createTarget.chooseProject(null)
    : null;
}

export type WorkflowStudioViewModel = ReturnType<
  typeof useWorkflowStudioViewModel
>;
