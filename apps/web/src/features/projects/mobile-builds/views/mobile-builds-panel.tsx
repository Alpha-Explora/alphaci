'use client';

import type { ReactNode } from 'react';

import type { AppRole } from '@/shared/api/contracts';
import {
  hasMobilePipeline,
  isMobileTemplate,
} from '../model/mobile-builds-rules';
import { useMobileBuildsViewModel } from '../view-models/use-mobile-builds-view-model';
import { MobileBuildsCard } from './mobile-builds-card';

export function MobileBuildsPanel({
  projectId,
  templateId,
  enabled,
  appRole,
  badges,
  clone,
  webOverview,
  onOpenPipeline,
  onOpenPullRequest,
}: Readonly<{
  projectId: string;
  templateId: string | null | undefined;
  enabled: boolean;
  appRole: AppRole | null | undefined;
  badges: (hasPipeline: boolean) => ReactNode;
  clone: ReactNode;
  webOverview: ReactNode;
  onOpenPipeline?: () => void;
  onOpenPullRequest?: (pullRequestNumber: number) => void;
}>) {
  const vm = useMobileBuildsViewModel({ projectId, enabled });
  const knownMobile = enabled && isMobileTemplate(templateId);
  const choosing = Boolean(vm.mobile?.branches.length);
  if (!knownMobile && !choosing && !vm.mobile?.framework) {
    return (
      <>
        {badges(false)}
        {webOverview}
      </>
    );
  }
  return (
    <>
      {badges(hasMobilePipeline(vm.mobile))}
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
