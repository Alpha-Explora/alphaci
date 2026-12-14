'use client';

import { useState } from 'react';

import { useApiResource } from '@/features/groups';

import { groupsRepository } from '../../data/groups-repository';
import { isGroupManagerRole } from '../../model/groups-rules';
import type {
  GroupSummary,
  UpdateGroupRequest,
} from '../../model/groups-types';

export interface GroupDetailViewModel {
  group: GroupSummary | null;
  status: ReturnType<typeof useApiResource<GroupSummary>>['state'];
  reload: () => void;
  canManage: boolean;
  canEdit: boolean;
  editOpen: boolean;
  setEditOpen: (open: boolean) => void;
  busy: boolean;
  toggleArchive: () => Promise<void>;
  saveGroup: (payload: UpdateGroupRequest) => Promise<string | null>;
}

export function useGroupDetailViewModel(groupId: string): GroupDetailViewModel {
  const { data, state, reload, setData } = useApiResource<GroupSummary>(
    () => groupsRepository.group(groupId),
    [groupId],
  );
  const [editOpen, setEditOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const canManage = isGroupManagerRole(data?.role);

  async function toggleArchive() {
    if (!data) return;
    setBusy(true);
    try {
      const updated =
        data.status === 'archived'
          ? await groupsRepository.reopenGroup(data.id)
          : await groupsRepository.archiveGroup(data.id);
      setData(() => updated);
    } catch {
      reload();
    } finally {
      setBusy(false);
    }
  }

  async function saveGroup(
    payload: UpdateGroupRequest,
  ): Promise<string | null> {
    if (!data) return 'The group could not be updated.';
    try {
      const updated = await groupsRepository.updateGroup(data.id, payload);
      setData(() => updated);
      return null;
    } catch {
      return 'The group could not be updated.';
    }
  }

  return {
    group: data,
    status: state,
    reload,
    canManage,
    canEdit: canManage && data?.status === 'active',
    editOpen,
    setEditOpen,
    busy,
    toggleArchive,
    saveGroup,
  };
}
