'use client';

import { useCallback, useEffect, useState } from 'react';

import { useAuthSession } from '@/features/auth/session';
import type { AppRole } from '@/shared/api/contracts';
import { canManageRequirements, roleCanStartRun } from '@/features/checklists';
import {
  resolveCanCreateProject,
  resolveCanCreateRepository,
} from '@/features/groups';

import { projectFoldersRepository } from '../data/project-folders-repository';
import {
  findFolder,
  loadErrorMessage,
  withFeatureCounts,
} from '../model/project-folder-rules';
import type {
  ProjectFolder,
  ProjectFoldersSnapshot,
  ProjectFoldersStatus,
  UnfiledProject,
} from '../model/project-folder-types';
import { useLatestRequestSequence } from '@shared/async/latest-request-sequence';

export interface ProjectFoldersViewModel {
  groupId: string;
  groupName: string;
  status: ProjectFoldersStatus;
  error: string | null;
  folders: ProjectFolder[];
  unfiled: UnfiledProject[];
  archivedProjects: ProjectFoldersSnapshot['archivedProjects'];
  count: number | null;
  canManage: boolean;
  canCreateProject: boolean;
  canCreateRepository: boolean;
  canVerifyInQaStudio: boolean;
  qaChecklistsEnabled: boolean;
  requirementCounts: Record<string, number> | null;
  appRole: AppRole | null;
  canManageRequirements: boolean;
  newFeatureRequest: NewFeatureRequest | null;
  requestNewFeature: (deliveryProjectId: string) => void;
  noteFeatureCount: (deliveryProjectId: string, count: number) => void;
  selected: ProjectFolder | null;
  openFolder: (deliveryProjectId: string) => void;
  closeFolder: () => void;
  reload: () => void;
}

interface Loaded<T> {
  groupId: string;
  value: T;
}

export interface NewFeatureRequest {
  deliveryProjectId: string;
  nonce: number;
}

export function useProjectFoldersViewModel(options: {
  groupId: string;
  groupName: string;
  qaChecklistsEnabled: boolean;
  initialFolderId?: string | null;
}): ProjectFoldersViewModel {
  const { groupId, groupName, qaChecklistsEnabled, initialFolderId } = options;
  const { session } = useAuthSession();
  const appRole = session?.appRole;

  const [snapshot, setSnapshot] =
    useState<Loaded<ProjectFoldersSnapshot> | null>(null);
  const [failure, setFailure] = useState<Loaded<string> | null>(null);
  const [counts, setCounts] = useState<Loaded<Record<
    string,
    number
  > | null> | null>(null);
  const [selection, setSelection] = useState<Loaded<string> | null>(() =>
    initialFolderId ? { groupId, value: initialFolderId } : null,
  );
  const [nonce, setNonce] = useState(0);
  const [featureRequest, setFeatureRequest] =
    useState<Loaded<NewFeatureRequest> | null>(null);
  const [featureCounts, setFeatureCounts] = useState<Loaded<
    Record<string, number>
  > | null>(null);
  const folderRequests = useLatestRequestSequence();
  const countRequests = useLatestRequestSequence();

  useEffect(() => {
    if (!groupId) return;
    const lease = folderRequests.begin();
    projectFoldersRepository
      .list(groupId)
      .then((value) => {
        if (!lease.isCurrent()) return;
        setSnapshot({ groupId, value });
        setFeatureCounts(null);
        setFailure(null);
      })
      .catch((cause: unknown) => {
        if (!lease.isCurrent()) return;
        setFailure({ groupId, value: loadErrorMessage(cause) });
      });
  }, [groupId, nonce, folderRequests]);

  useEffect(() => {
    if (!groupId || !qaChecklistsEnabled) return;
    const lease = countRequests.begin();
    projectFoldersRepository
      .requirementCounts(groupId)
      .then((value) => {
        if (lease.isCurrent()) setCounts({ groupId, value });
      })
      .catch(() => {
        if (lease.isCurrent()) setCounts({ groupId, value: null });
      });
  }, [groupId, qaChecklistsEnabled, nonce, countRequests]);

  const current = currentFor(snapshot, groupId);
  const error = currentFor(failure, groupId);
  const view = snapshotFields(current, currentFor(featureCounts, groupId));

  const reload = useCallback(() => setNonce((n) => n + 1), []);

  const openFolder = useCallback(
    (deliveryProjectId: string) => {
      setFeatureRequest(null);
      setSelection({ groupId, value: deliveryProjectId });
    },
    [groupId],
  );
  const closeFolder = useCallback(() => {
    setFeatureRequest(null);
    setSelection(null);
  }, []);
  const requestNewFeature = useCallback(
    (deliveryProjectId: string) => {
      setSelection({ groupId, value: deliveryProjectId });
      setFeatureRequest((previous) => ({
        groupId,
        value: { deliveryProjectId, nonce: (previous?.value.nonce ?? 0) + 1 },
      }));
    },
    [groupId],
  );
  const noteFeatureCount = useCallback(
    (deliveryProjectId: string, count: number) =>
      setFeatureCounts((previous) => {
        const known = previous?.groupId === groupId ? previous.value : {};
        if (known[deliveryProjectId] === count) return previous;
        return { groupId, value: { ...known, [deliveryProjectId]: count } };
      }),
    [groupId],
  );

  return {
    groupId,
    groupName,
    status: statusOf(current, error),
    error,
    ...view,
    canCreateProject: resolveCanCreateProject(
      current?.canCreateProject,
      appRole,
    ),
    canCreateRepository: resolveCanCreateRepository(
      current?.canCreateRepository,
      appRole,
    ),
    canVerifyInQaStudio: qaChecklistsEnabled && roleCanStartRun(appRole),
    qaChecklistsEnabled,
    requirementCounts: qaChecklistsEnabled ? currentFor(counts, groupId) : null,
    appRole: appRole ?? null,
    canManageRequirements:
      qaChecklistsEnabled && canManageRequirements(appRole),
    newFeatureRequest: currentFor(featureRequest, groupId),
    requestNewFeature,
    noteFeatureCount,
    selected: findFolder(view.folders, currentFor(selection, groupId)),
    openFolder,
    closeFolder,
    reload,
  };
}

function currentFor<T>(loaded: Loaded<T> | null, groupId: string): T | null {
  return loaded && loaded.groupId === groupId ? loaded.value : null;
}

function snapshotFields(
  current: ProjectFoldersSnapshot | null,
  featureCounts: Record<string, number> | null,
) {
  if (!current) {
    return {
      folders: [],
      unfiled: [],
      archivedProjects: [],
      count: null,
      canManage: false,
    };
  }
  return {
    folders: featureCounts
      ? withFeatureCounts(current.folders, featureCounts)
      : current.folders,
    unfiled: current.unfiled,
    archivedProjects: current.archivedProjects,
    count: current.folders.length,
    canManage: current.canManage,
  };
}

function statusOf(
  current: ProjectFoldersSnapshot | null,
  error: string | null,
): ProjectFoldersStatus {
  if (current) return 'ready';
  return error ? 'error' : 'loading';
}
