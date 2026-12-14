'use client';

import { useBranchPreviewsViewModel } from '../view-models/use-branch-previews-view-model';
import { BranchPreviewsView } from './branch-previews-view';

export function BranchPreviewsPanel({
  projectId,
  enabled,
  limit,
  moreHref,
}: Readonly<{
  projectId: string;
  enabled: boolean;
  limit?: number;
  moreHref?: string;
}>) {
  const { previews, status, error } = useBranchPreviewsViewModel({
    projectId,
    enabled,
  });

  return (
    <BranchPreviewsView
      previews={previews}
      status={status}
      error={error}
      {...(typeof limit === 'number' ? { limit } : {})}
      {...(moreHref ? { moreHref } : {})}
    />
  );
}
