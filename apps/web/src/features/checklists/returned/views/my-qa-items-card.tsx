'use client';

import type { AppRole } from '@/shared/api/contracts';

import type { QaScope } from '../../model/qa-scope';
import { ProjectMyItemsCard } from './project-my-items-card';

export function MyQaItemsCard({
  qaScope,
  projectListElsewhere = false,
  enabled,
  appRole,
  highlightRequested,
}: Readonly<{
  enabled: boolean;
  appRole: AppRole | null | undefined;
  highlightRequested?: boolean;
  qaScope: QaScope;
  projectListElsewhere?: boolean;
}>) {
  if (qaScope.kind !== 'project' || projectListElsewhere) return null;
  return (
    <ProjectMyItemsCard
      deliveryProjectId={qaScope.deliveryProjectId}
      enabled={enabled}
      appRole={appRole}
      highlightRequested={highlightRequested}
      hideWhenEmpty
    />
  );
}
