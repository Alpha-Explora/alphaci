'use client';

import type { ReactNode } from 'react';

import type { DeploymentLogFocus } from '@/features/projects/deployment-logs';
import { useBranchPreviewsViewModel } from '../view-models/use-branch-previews-view-model';
import { ProductionDeploymentView } from './production-deployment-view';

export function ProductionDeploymentPanel({
  aside,
  projectId,
  enabled,
  onOpenFullLogs,
  onOpenPullRequest,
}: Readonly<{
  aside?: ReactNode;
  projectId: string;
  enabled: boolean;
  onOpenFullLogs?: (focus: DeploymentLogFocus) => void;
  onOpenPullRequest?: (pullRequestNumber: number) => void;
}>) {
  const { previews, status, error } = useBranchPreviewsViewModel({
    projectId,
    enabled,
  });

  return (
    <ProductionDeploymentView
      aside={aside}
      error={error}
      onOpenFullLogs={onOpenFullLogs}
      onOpenPullRequest={onOpenPullRequest}
      previews={previews}
      projectId={projectId}
      status={status}
    />
  );
}
