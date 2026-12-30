'use client';

import type { ReactNode } from 'react';

import type { AppRole } from '@/shared/api/contracts';
import { isMobileTemplate } from '../model/mobile-builds-rules';
import { useMobileBuildsViewModel } from '../view-models/use-mobile-builds-view-model';
import { MobileBuildsCard } from './mobile-builds-card';

export function MobileBuildsPanel({
  projectId,
  templateId,
  enabled,
  appRole,
  clone,
  webOverview,
  onOpenPipeline,
  onOpenPullRequest,
}: Readonly<{
  projectId: string;
  templateId: string | null | undefined;
  enabled: boolean;
  appRole: AppRole | null | undefined;
  clone: ReactNode;
  webOverview: ReactNode;
  onOpenPipeline?: () => void;
  onOpenPullRequest?: (pullRequestNumber: number) => void;
}>) {
  const vm = useMobileBuildsViewModel({ projectId, enabled });
  const knownMobile = enabled && isMobileTemplate(templateId);
  if (!knownMobile && !vm.mobile?.framework) return webOverview;
  return (
    <>
      <MobileBuildsCard
        vm={vm}
        appRole={appRole}
        onOpenPipeline={onOpenPipeline}
        onOpenPullRequest={onOpenPullRequest}
      />
      {clone}
    </>
  );
}
