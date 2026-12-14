import { getProjectOptions } from '@/features/workflows/data';
import {
  addProjectDomain,
  createWorkflowUpdatePullRequest as requestWorkflowUpdatePullRequest,
  detachDeploymentTarget as requestDetachDeploymentTarget,
  disconnectProject,
  getDeploymentTargetActions,
  getProjectAuditEvents,
  getProjectCiRuns,
  getProjectCommits,
  getProjectDeployments,
  getProjectDomains,
  getProjectDrift,
  getProjectFolder,
  getProjectOverview,
  getProjectPreviews,
  getWorkflowSettings,
  previewWorkflowSettings as requestPreviewWorkflowSettings,
  reinstallDeploymentSecrets as requestReinstallDeploymentSecrets,
  removeProjectDomain,
  repairProjectDriftFinding,
  resumeDeploymentTargetDeploys as requestResumeDeploymentTargetDeploys,
  rollbackDeploymentTarget as requestRollbackDeploymentTarget,
  runProjectDriftDetection,
  syncDeploymentTarget as requestSyncDeploymentTarget,
  syncProjectAuditEvents,
  syncProjectSnapshot,
  updateDeploymentTarget as requestUpdateDeploymentTarget,
  verifyProjectDomain,
} from '../detail/data/projects-api';

import type {
  DeploymentTarget,
  DeploymentTargetActionsResponse,
  DeploymentTargetSyncResponse,
  DetachDeploymentTargetResponse,
  DisconnectProjectResponse,
  ProjectAuditEventsResponse,
  ProjectAuditPageRequest,
  ProjectCiRunsResponse,
  ProjectCommitsPageRequest,
  ProjectCommitsResponse,
  ProjectDeploymentsResponse,
  ProjectDriftRepairAction,
  ProjectDriftResponse,
  ProjectSyncSnapshotResponse,
  ReinstallDeploymentSecretsResponse,
  ResumeDeploymentTargetDeploysResponse,
  RollbackDeploymentTargetResponse,
  UpdateDeploymentTargetRequest,
  WorkflowSettings,
  WorkflowSettingsPreviewResponse,
  WorkflowUpdatePullRequestResponse,
} from '@/shared/api/contracts';
import type {
  AddCustomDomainRequest,
  CustomDomain,
  ProjectOverviewResponse,
  ProjectPreviewsResponse,
  RemoveCustomDomainResponse,
} from '../model/projects-types';
import { normaliseProjectFolder } from '../detail/model/project-folder-rules';
import type { ProjectFolderSummary } from '../detail/model/project-folder-types';

export const projectsRepository = {
  overview(projectId: string): Promise<ProjectOverviewResponse> {
    return getProjectOverview(projectId);
  },

  async folder(projectId: string): Promise<ProjectFolderSummary | null> {
    return normaliseProjectFolder(await getProjectFolder(projectId));
  },

  previews(projectId: string): Promise<ProjectPreviewsResponse> {
    return getProjectPreviews(projectId);
  },

  domains(projectId: string): Promise<CustomDomain[]> {
    return getProjectDomains(projectId);
  },

  addDomain(
    projectId: string,
    body: AddCustomDomainRequest,
  ): Promise<CustomDomain> {
    return addProjectDomain(projectId, body);
  },

  verifyDomain(projectId: string, domainId: string): Promise<CustomDomain> {
    return verifyProjectDomain(projectId, domainId);
  },

  removeDomain(
    projectId: string,
    domainId: string,
  ): Promise<RemoveCustomDomainResponse> {
    return removeProjectDomain(projectId, domainId);
  },

  async enforcedOrg(): Promise<string | undefined> {
    return (await getProjectOptions()).enforcedOrg;
  },

  disconnect(
    projectId: string,
    options: {
      deleteGithubRepo: boolean;
      deleteProviderResources: boolean;
      deleteSonarProject: boolean;
    },
    repoFullName: string,
  ): Promise<DisconnectProjectResponse> {
    const body = {
      ...(options.deleteGithubRepo
        ? { deleteGithubRepo: true, confirmRepoName: repoFullName }
        : {}),
      ...(options.deleteProviderResources
        ? { deleteProviderResources: true }
        : {}),
      ...(options.deleteSonarProject ? { deleteSonarProject: true } : {}),
    };
    return disconnectProject(
      projectId,
      Object.keys(body).length > 0 ? body : undefined,
    );
  },

  workflowSettings(projectId: string): Promise<WorkflowSettings> {
    return getWorkflowSettings(projectId).then((response) => response.settings);
  },

  previewWorkflowSettings(
    projectId: string,
    settings: WorkflowSettings,
  ): Promise<WorkflowSettingsPreviewResponse> {
    return requestPreviewWorkflowSettings(projectId, settings);
  },

  createWorkflowUpdatePullRequest(
    projectId: string,
    settings: WorkflowSettings,
  ): Promise<WorkflowUpdatePullRequestResponse> {
    return requestWorkflowUpdatePullRequest(projectId, settings);
  },

  ciRuns(projectId: string): Promise<ProjectCiRunsResponse> {
    return getProjectCiRuns(projectId);
  },

  deployments(projectId: string): Promise<ProjectDeploymentsResponse> {
    return getProjectDeployments(projectId);
  },

  drift(projectId: string): Promise<ProjectDriftResponse> {
    return getProjectDrift(projectId);
  },

  runDrift(projectId: string): Promise<ProjectDriftResponse> {
    return runProjectDriftDetection(projectId);
  },

  repairDrift(
    projectId: string,
    findingId: string,
    action: ProjectDriftRepairAction,
  ) {
    return repairProjectDriftFinding(projectId, findingId, action);
  },

  audit(
    projectId: string,
    page?: ProjectAuditPageRequest,
  ): Promise<ProjectAuditEventsResponse> {
    return getProjectAuditEvents(projectId, page);
  },

  syncAudit(projectId: string): Promise<unknown> {
    return syncProjectAuditEvents(projectId);
  },

  commits(
    projectId: string,
    page?: ProjectCommitsPageRequest,
  ): Promise<ProjectCommitsResponse> {
    return getProjectCommits(projectId, page);
  },

  syncSnapshot(projectId: string): Promise<ProjectSyncSnapshotResponse> {
    return syncProjectSnapshot(projectId);
  },

  updateDeploymentTarget(
    projectId: string,
    targetId: string,
    payload: UpdateDeploymentTargetRequest,
  ): Promise<DeploymentTarget> {
    return requestUpdateDeploymentTarget(projectId, targetId, payload);
  },

  syncDeploymentTarget(
    projectId: string,
    targetId: string,
  ): Promise<DeploymentTargetSyncResponse> {
    return requestSyncDeploymentTarget(projectId, targetId);
  },

  detachDeploymentTarget(
    projectId: string,
    targetId: string,
    deleteProviderResource: boolean,
  ): Promise<DetachDeploymentTargetResponse> {
    return requestDetachDeploymentTarget(projectId, targetId, {
      deleteProviderResource,
    });
  },

  targetActions(
    projectId: string,
    targetId: string,
  ): Promise<DeploymentTargetActionsResponse> {
    return getDeploymentTargetActions(projectId, targetId);
  },

  reinstallDeploymentSecrets(
    projectId: string,
    targetId: string,
  ): Promise<ReinstallDeploymentSecretsResponse> {
    return requestReinstallDeploymentSecrets(projectId, targetId);
  },

  rollbackDeploymentTarget(
    projectId: string,
    targetId: string,
    body: { deployId: string; reason: string },
  ): Promise<RollbackDeploymentTargetResponse> {
    return requestRollbackDeploymentTarget(projectId, targetId, body);
  },

  resumeDeploymentTargetDeploys(
    projectId: string,
    targetId: string,
  ): Promise<ResumeDeploymentTargetDeploysResponse> {
    return requestResumeDeploymentTargetDeploys(projectId, targetId);
  },
};
