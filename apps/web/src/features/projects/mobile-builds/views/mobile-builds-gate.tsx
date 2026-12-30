'use client';

import type { ReactNode } from 'react';

import { hasMobilePipeline } from '../model/mobile-builds-rules';
import { useMobileBuildsViewModel } from '../view-models/use-mobile-builds-view-model';

export function MobileBuildsGate({
  projectId,
  enabled,
  fallback,
  children,
}: Readonly<{
  projectId: string;
  enabled: boolean;
  fallback: ReactNode;
  children: ReactNode;
}>) {
  const vm = useMobileBuildsViewModel({ projectId, enabled });
  if (enabled && vm.status === 'loading') return null;
  return hasMobilePipeline(vm.mobile) ? children : fallback;
}
