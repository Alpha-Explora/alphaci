'use client';

import type { DeploymentLogFocus } from '@/features/projects/deployment-logs';
import { useBranchPreviewsViewModel } from '../view-models/use-branch-previews-view-model';
import { ProductionDeploymentView } from './production-deployment-view';

export function ProductionDeploymentPanel({
  projectId,
  enabled,
  onOpenFullLogs,
  onOpenPullRequest,
}: Readonly<{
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
      error={error}
      onOpenFullLogs={onOpenFullLogs}
      onOpenPullRequest={onOpenPullRequest}
      previews={previews}
      projectId={projectId}
      status={status}
    />
  );
}
