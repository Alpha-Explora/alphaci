'use client';

import { useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';

import { getDeliveryProject } from '@/features/groups/data';
import type { WorkspaceSummary } from '@/shared/api/contracts';

import {
  applicableTargetProject,
  chosenTargetProject,
  createTargetView,
  effectiveDeliveryProjectId,
  parseCreateTargetParams,
  readTargetProject,
  type CreateTargetView,
  type ProjectChoiceOption,
  type ResolvedTargetProject,
} from '../model/create-target-rules';

export interface CreateTarget extends CreateTargetView {
  initialGroupId: string | null;
  chooseProject: (option: ProjectChoiceOption | null) => void;
  deliveryProjectIdFor: (
    workspaceId: string | null | undefined,
  ) => string | undefined;
}

export function useCreateTarget(options: {
  guest: boolean;
  workspaces: WorkspaceSummary[] | null;
  selectedWorkspaceId: string | null;
  selectWorkspace: (workspaceId: string) => void;
  openSetup: () => void;
}): CreateTarget {
  const { guest, workspaces, selectedWorkspaceId, selectWorkspace, openSetup } =
    options;
  const searchParams = useSearchParams();
  const link = parseCreateTargetParams(searchParams);
  const [initialGroupId] = useState(link.groupId);
  const [target, setTarget] = useState<ResolvedTargetProject | null>(null);
  const [chosen, setChosen] = useState<ResolvedTargetProject | null>(null);
  const searchKey = searchParams.toString();
  const [seenSearch, setSeenSearch] = useState(searchKey);

  if (searchKey !== seenSearch) {
    setSeenSearch(searchKey);
    if (searchParams.get('tab') === 'setup') openSetup();
    if (
      link.groupId &&
      workspaces?.some((workspace) => workspace.id === link.groupId)
    ) {
      selectWorkspace(link.groupId);
    }
    if (!link.deliveryProjectId) setTarget(null);
  }

  const deliveryProjectId =
    searchParams.get('tab') === 'setup' ? link.deliveryProjectId : null;
  useEffect(() => {
    if (!deliveryProjectId || guest) return;
    let active = true;
    getDeliveryProject(deliveryProjectId)
      .then((raw) => {
        if (active) setTarget(readTargetProject(raw, deliveryProjectId));
      })
      .catch(() => {
        if (active) setTarget(null);
      });
    return () => {
      active = false;
    };
  }, [deliveryProjectId, guest]);

  const linked = deliveryProjectId ? target : null;
  return {
    ...createTargetView({ linked, chosen, selectedWorkspaceId, workspaces }),
    initialGroupId,
    chooseProject: (option) =>
      setChosen(chosenTargetProject(option, selectedWorkspaceId)),
    deliveryProjectIdFor: (forWorkspaceId) =>
      effectiveDeliveryProjectId(
        applicableTargetProject(linked, chosen, forWorkspaceId),
        forWorkspaceId,
      ),
  };
}
