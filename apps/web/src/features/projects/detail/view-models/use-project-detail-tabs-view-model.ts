'use client';

import { useState } from 'react';

import { useCapabilities } from '@/features/capabilities/current';
import { getRuns } from '@/features/runs/data';
import { actingQaRole, type SpecialAccess } from '@/shared/api/special-access';
import type { DeploymentLogFocus } from '@/features/projects/deployment-logs';
import { projectsRepository } from '../../data/projects-repository';
import type { ProjectStatus } from '../../model/projects-types';
import type {
  AppRole,
  DeploymentTarget,
  RunsResponse,
  ProjectDeploymentsResponse,
  ProjectOverviewResponse,
  WorkflowFileMetadata,
} from '@/shared/api/contracts';
import {
  applyTargetChange,
  applyTargetCreated,
  applyTargetDetached,
  isCiRunsQueryEnabled,
  isDeploymentsQueryEnabled,
  isWorkflowSettingsQueryEnabled,
  overviewCapabilityFlags,
  overviewTabData,
  pipelineConfigurationAvailable,
  pipelineViewFromHash,
  resolvePipelineView,
  resolveVisibleTab,
  shouldHighlightMyQaItems,
  hostingFocusFromHash,
  tabFromHash,
  commitsBranchFromUrl,
  visibleProjectDetailTabs,
  workflowUpdateAccess,
  type HostingFocus,
  type PipelineView,
  type ProjectDetailTab,
  type WorkflowUpdateAccess,
} from '../model/project-detail-tab-rules';
import { useLazyProjectQuery } from './use-lazy-project-query';
import type { BrowseCommit } from '../model/code-commit-rules';
import {
  useProjectAuditViewModel,
  type ProjectAuditViewModel,
} from './use-project-audit-view-model';
import { useProjectWorkflowSettingsViewModel } from './use-project-workflow-settings-view-model';
import type { ProjectWorkflowSettingsViewModel } from './use-project-workflow-settings-view-model';

export interface ProjectDetailTabsViewModel {
  tab: ProjectDetailTab;
  setTab: (tab: ProjectDetailTab) => void;
  visibleTabs: ProjectDetailTab[];
  appRole: AppRole | undefined;
  qaRole: AppRole | undefined;
  viewerLogin: string | undefined;
  qaChecklistsEnabled: boolean;
  highlightMyQaItems: boolean;
  openMyQaItems: () => void;
  logFocus: DeploymentLogFocus | null;
  openTargetLogs: (focus: DeploymentLogFocus) => void;
  hostingFocus: HostingFocus | null;
  pullFocus: number | null;
  openPullRequest: (pullRequestNumber: number) => void;
  commitsBranch: string | null;
  openCommits: (branch?: string | null) => void;
  codeCommit: BrowseCommit | null;
  openCodeAt: (commit: BrowseCommit) => void;
  pipelineView: PipelineView;
  setPipelineView: (view: PipelineView) => void;
  pipelineConfigurationAvailable: boolean;
  openPipeline: (view: PipelineView) => void;
  status: ProjectStatus;
  error: string | null;
  overview: ProjectOverviewResponse | null;
  workflowFiles: WorkflowFileMetadata[];
  deploymentTargets: DeploymentTarget[];
  envMetadata: ProjectOverviewResponse['environment']['items'];
  handleTargetChanged: (target: DeploymentTarget) => void;
  handleTargetCreated: (target: DeploymentTarget) => void;
  handleTargetDetached: (targetId: string) => void;
  envProvisioningEnabled: boolean;
  previewDeploymentsEnabled: boolean;
  ciRunTrackingEnabled: boolean;
  deploymentHistoryEnabled: boolean;
  projectTargetManagementEnabled: boolean;
  workflowSettingsPreviewEnabled: boolean;
  workflowUpdatePrEnabled: boolean;
  mobileBuildsEnabled: boolean;
  workflowUpdateAccess: WorkflowUpdateAccess;
  ciRuns: RunsResponse | null;
  ciRunsError: string | null;
  deployments: ProjectDeploymentsResponse | null;
  deploymentsError: string | null;
  reloadDeployments: () => void;
  audit: ProjectAuditViewModel;
  workflow: ProjectWorkflowSettingsViewModel;
}

function loadOverview(projectId: string): Promise<ProjectOverviewResponse> {
  return projectsRepository.overview(projectId);
}

function loadDeployments(
  projectId: string,
): Promise<ProjectDeploymentsResponse> {
  return projectsRepository.deployments(projectId);
}

export function useProjectDetailTabsViewModel(options: {
  projectId: string;
  repoFullName?: string;
  workflowFilesFallback: WorkflowFileMetadata[] | null | undefined;
  appRole?: AppRole;
  specialAccess?: readonly SpecialAccess[];
  viewerLogin?: string;
  canAccessQa?: boolean;
}): ProjectDetailTabsViewModel {
  const {
    projectId,
    repoFullName,
    workflowFilesFallback,
    appRole,
    specialAccess,
    viewerLogin,
    canAccessQa = true,
  } = options;
  const [selectedTab, setTabState] = useState<ProjectDetailTab>(
    () =>
      (typeof window === 'undefined'
        ? null
        : tabFromHash(window.location.hash)) ?? 'overview',
  );
  const [highlightMyQaItems] = useState<boolean>(() =>
    typeof window === 'undefined'
      ? false
      : shouldHighlightMyQaItems(window.location.search),
  );
  const [logFocus, setLogFocus] = useState<DeploymentLogFocus | null>(null);
  const [hostingFocus, setHostingFocus] = useState<HostingFocus | null>(() =>
    typeof window === 'undefined'
      ? null
      : hostingFocusFromHash(window.location.hash),
  );
  const [pullFocus, setPullFocus] = useState<number | null>(null);
  const [codeCommit, setCodeCommit] = useState<BrowseCommit | null>(null);
  const [commitsBranch, setCommitsBranch] = useState<string | null>(() =>
    typeof window === 'undefined'
      ? null
      : commitsBranchFromUrl(window.location.hash, window.location.search),
  );
  const [selectedPipelineView, setPipelineView] = useState<PipelineView>(() =>
    typeof window === 'undefined'
      ? 'runs'
      : pipelineViewFromHash(window.location.hash),
  );

  const caps = useCapabilities();
  const qaChecklistsEnabled = caps.qaChecklistsEnabled && canAccessQa;
  const visibleTabs = visibleProjectDetailTabs(
    appRole,
    { qaChecklistsEnabled },
    specialAccess,
  );
  const tab = resolveVisibleTab(selectedTab, visibleTabs);
  const configurationAvailable = pipelineConfigurationAvailable(visibleTabs);
  const pipelineView = resolvePipelineView(
    selectedPipelineView,
    configurationAvailable,
  );
  const overviewQuery = useLazyProjectQuery<ProjectOverviewResponse>({
    projectId,
    enabled: Boolean(projectId),
    load: loadOverview,
    errorMessage: 'Unable to load project overview.',
  });
  const overview = overviewQuery.data;
  const overviewCaps = overviewCapabilityFlags(overview);
  const tabData = overviewTabData(overview, workflowFilesFallback);

  const workflow = useProjectWorkflowSettingsViewModel({
    projectId,
    enabled: isWorkflowSettingsQueryEnabled({
      tab,
      pipelineView,
      workflowSettingsPreviewEnabled: caps.workflowSettingsPreviewEnabled,
      overviewWorkflowSettings: overviewCaps.workflowSettings,
    }),
  });
  const ciRunsQuery = useLazyProjectQuery<RunsResponse>({
    projectId: repoFullName ?? '',
    enabled: isCiRunsQueryEnabled({
      tab,
      pipelineView,
      ciRunTrackingEnabled: caps.ciRunTrackingEnabled,
      overviewCiRunTracking: overviewCaps.ciRunTracking,
    }),
    load: getRuns,
    errorMessage: 'Unable to load CI runs.',
  });
  const deploymentsQuery = useLazyProjectQuery<ProjectDeploymentsResponse>({
    projectId,
    enabled: isDeploymentsQueryEnabled({
      tab,
      deploymentHistoryEnabled: caps.deploymentHistoryEnabled,
      overviewDeploymentHistory: overviewCaps.deploymentHistory,
    }),
    load: loadDeployments,
    errorMessage: 'Unable to load deployment history.',
  });
  const audit = useProjectAuditViewModel({
    projectId,
    enabled: tab === 'audit',
  });

  const { workflowFiles, deploymentTargets, envMetadata } = tabData;

  function setTab(next: ProjectDetailTab) {
    setHostingFocus(null);
    setLogFocus(null);
    setPullFocus(null);
    setCommitsBranch(null);
    setCodeCommit(null);
    setPipelineView('runs');
    setTabState(next);
  }

  function openPipeline(view: PipelineView) {
    setTab('pipeline');
    setPipelineView(view);
  }

  function openMyQaItems() {
    setHostingFocus(null);
    setLogFocus(null);
    setPullFocus(null);
    setTabState('board');
  }

  function openTargetLogs(focus: DeploymentLogFocus) {
    setHostingFocus(null);
    setPullFocus(null);
    setLogFocus(focus);
    setTabState('hosting');
  }

  function openCommits(branch?: string | null) {
    setHostingFocus(null);
    setLogFocus(null);
    setPullFocus(null);
    setCommitsBranch(branch ?? null);
    setTabState('commits');
  }

  function openPullRequest(pullRequestNumber: number) {
    setHostingFocus(null);
    setLogFocus(null);
    setPullFocus(pullRequestNumber);
    setTabState('pulls');
  }

  function openCodeAt(commit: BrowseCommit) {
    setHostingFocus(null);
    setLogFocus(null);
    setPullFocus(null);
    setCodeCommit(commit);
    setTabState('code');
  }

  function handleTargetChanged(target: DeploymentTarget) {
    overviewQuery.setData((current) =>
      applyTargetChange(current, projectId, target),
    );
  }

  function handleTargetCreated(target: DeploymentTarget) {
    overviewQuery.setData((current) =>
      applyTargetCreated(current, projectId, target),
    );
  }

  function handleTargetDetached(targetId: string) {
    overviewQuery.setData((current) =>
      applyTargetDetached(current, projectId, targetId),
    );
  }

  return {
    tab,
    setTab,
    visibleTabs,
    appRole,
    qaRole: actingQaRole(appRole, specialAccess),
    viewerLogin,
    qaChecklistsEnabled,
    highlightMyQaItems,
    openMyQaItems,
    logFocus,
    openTargetLogs,
    hostingFocus,
    pullFocus,
    openPullRequest,
    commitsBranch,
    openCommits,
    codeCommit,
    openCodeAt,
    pipelineView,
    setPipelineView,
    pipelineConfigurationAvailable: configurationAvailable,
    openPipeline,
    status: overviewQuery.status,
    error: overviewQuery.error,
    overview,
    workflowFiles,
    deploymentTargets,
    envMetadata,
    handleTargetChanged,
    handleTargetCreated,
    handleTargetDetached,
    envProvisioningEnabled: caps.envProvisioningEnabled,
    previewDeploymentsEnabled: caps.previewDeploymentsEnabled,
    ciRunTrackingEnabled: caps.ciRunTrackingEnabled,
    deploymentHistoryEnabled: caps.deploymentHistoryEnabled,
    projectTargetManagementEnabled: caps.projectTargetManagementEnabled,
    workflowSettingsPreviewEnabled: caps.workflowSettingsPreviewEnabled,
    workflowUpdatePrEnabled: caps.workflowUpdatePrEnabled,
    mobileBuildsEnabled: caps.mobileBuildsEnabled,
    workflowUpdateAccess: workflowUpdateAccess({
      appRole,
      workflowTabVisible: configurationAvailable,
      updatePrEnabled: caps.workflowUpdatePrEnabled,
      settingsPreviewEnabled: caps.workflowSettingsPreviewEnabled,
      projectWorkflowSettings: overviewCaps.workflowSettings,
    }),
    ciRuns: ciRunsQuery.data,
    ciRunsError: ciRunsQuery.error,
    deployments: deploymentsQuery.data,
    deploymentsError: deploymentsQuery.error,
    reloadDeployments: deploymentsQuery.reload,
    audit,
    workflow,
  };
}
