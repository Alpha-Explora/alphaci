'use client';

import { useMemo, useState } from 'react';

import { useBranchPreviewsViewModel } from '@/features/projects/previews';
import { withPreviewCommitMessages } from '../../model/deploy-facts-rules';
import type { ProjectStatus } from '../../model/projects-types';
import type {
  DeploymentTarget,
  EnvVarMetadata,
  ProjectBranchPreview,
  ProjectDeploymentHistoryItem,
  ProjectDeploymentsResponse,
} from '@/shared/api/contracts';
import {
  deploysForEnvironment,
  deriveHostingEnvironments,
  hostingNotice,
  resolvePreviewBranch,
  selectEnvironment,
  targetDeploys,
  type EnvironmentDeploys,
  type HostingEnvironment,
  type HostingEnvironmentKind,
} from '../model/hosting-environment-rules';

export interface HostingTabViewModel {
  status: ProjectStatus;
  targets: DeploymentTarget[];
  target: DeploymentTarget;
  selectTarget: (targetId: string) => void;
  environments: HostingEnvironment[];
  environment: HostingEnvironment;
  selectEnvironment: (kind: HostingEnvironmentKind) => void;
  previewBranch: string | null;
  selectPreviewBranch: (branch: string) => void;
  previews: ProjectBranchPreview[] | null;
  notice: string | null;
  retry: () => void;
  deploys: EnvironmentDeploys;
  allDeploys: ProjectDeploymentHistoryItem[];
}

export function useHostingTabViewModel(options: {
  projectId: string;
  targets: DeploymentTarget[];
  metadata: EnvVarMetadata[];
  deployments: ProjectDeploymentsResponse | null;
  deploymentsError: string | null;
  reloadDeployments: () => void;
  previewsEnabled: boolean;
  initialTargetId: string | null;
}): HostingTabViewModel {
  const {
    projectId,
    targets,
    metadata,
    deployments,
    deploymentsError,
    reloadDeployments,
    previewsEnabled,
  } = options;
  const [targetId, setTargetId] = useState<string | null>(
    options.initialTargetId,
  );
  const [kind, setKind] = useState<HostingEnvironmentKind>('production');
  const [askedPreviewBranch, setAskedPreviewBranch] = useState<string | null>(
    null,
  );
  const branchPreviews = useBranchPreviewsViewModel({
    projectId,
    enabled: previewsEnabled,
  });

  const target = targets.find((item) => item.id === targetId) ?? targets[0];
  const previews = previewsEnabled
    ? (branchPreviews.previews?.branches ?? null)
    : null;
  const history = useMemo(
    () => withPreviewCommitMessages(deployments?.deployments ?? [], previews),
    [deployments, previews],
  );
  const siblings = useMemo(
    () => targets.filter((item) => item.slot === target.slot),
    [target.slot, targets],
  );
  const environments = useMemo(
    () =>
      deriveHostingEnvironments({
        target,
        siblings,
        previews,
        metadata,
        deployments: history,
      }),
    [history, metadata, previews, siblings, target],
  );
  const environment = selectEnvironment(environments, kind);

  function retry() {
    reloadDeployments();
    if (previewsEnabled) branchPreviews.reload();
  }

  return {
    status: branchPreviews.status,
    targets,
    target,
    selectTarget: setTargetId,
    environments,
    environment,
    selectEnvironment: setKind,
    previewBranch: resolvePreviewBranch(
      environment.previewBranches,
      askedPreviewBranch,
    ),
    selectPreviewBranch: setAskedPreviewBranch,
    previews,
    notice: hostingNotice({
      provider: target.provider,
      deployments,
      deploymentsError,
      previews: previewsEnabled ? branchPreviews.previews : null,
      previewsError: previewsEnabled ? branchPreviews.error : null,
    }),
    retry,
    deploys: deploysForEnvironment(history, target.id, environment),
    allDeploys: targetDeploys(history, target.id),
  };
}
