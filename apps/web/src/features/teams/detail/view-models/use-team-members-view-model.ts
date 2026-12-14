'use client';

import { useState } from 'react';

import { useAuthSession } from '@/features/auth/session';
import {
  isGroupManagerRole,
  useApiResource,
  type GroupMember,
  type ResourceState,
} from '@/features/groups';
import { getGroupMembers } from '@/features/groups/data';

import type { Team } from '../../model/teams-types';

export interface TeamMembersViewModel {
  status: ResourceState;
  members: GroupMember[];
  reload: () => void;
  canManage: boolean;
  currentUserId: string;
  addOpen: boolean;
  openAdd: () => void;
  closeAdd: () => void;
  applyChange: (updater: (current: GroupMember[]) => GroupMember[]) => void;
  applyAdded: (member: GroupMember) => void;
}

export function useTeamMembersViewModel(options: {
  team: Team;
  onMembershipChanged?: () => void;
}): TeamMembersViewModel {
  const { team, onMembershipChanged } = options;
  const { session } = useAuthSession();
  const [addOpen, setAddOpen] = useState(false);
  const resource = useApiResource<GroupMember[]>(
    () => getGroupMembers(team.id),
    [team.id],
  );

  return {
    status: resource.state,
    members: resource.data ?? [],
    reload: resource.reload,
    canManage: isGroupManagerRole(team.role),
    currentUserId: session?.user.id ?? '',
    addOpen,
    openAdd: () => setAddOpen(true),
    closeAdd: () => setAddOpen(false),
    applyChange: (updater) => {
      resource.setData((current) => updater(current ?? []));
      onMembershipChanged?.();
    },
    applyAdded: (member) => {
      resource.setData((current) => [member, ...(current ?? [])]);
      onMembershipChanged?.();
    },
  };
}
