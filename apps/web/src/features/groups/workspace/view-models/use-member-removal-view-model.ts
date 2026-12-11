'use client';

import { useState } from 'react';

import { serverErrorMessage } from '@/shared/api/error-message';
import { ApiError } from '@/shared/api/request';

import { removeGroupMember } from '../../data/hierarchy-api';
import type { GroupMember } from '../../data/hierarchy-contracts';

export interface MemberRemovalViewModel {
  busyId: string | null;
  confirmId: string | null;
  error: string | null;
  confirm: (memberId: string | null) => void;
  remove: (member: GroupMember) => Promise<void>;
}

/** Removing a member from the roster: confirm, remove, mark the row removed. */
export function useMemberRemovalViewModel({
  groupId,
  onMembersChange,
}: Readonly<{
  groupId: string;
  onMembersChange: (update: (current: GroupMember[]) => GroupMember[]) => void;
}>): MemberRemovalViewModel {
  const [busyId, setBusyId] = useState<string | null>(null);
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function remove(member: GroupMember) {
    setBusyId(member.id);
    setConfirmId(null);
    setError(null);
    try {
      await removeGroupMember(groupId, member.id);
      onMembersChange((current) =>
        current.map((item) =>
          item.id === member.id
            ? { ...item, memberStatus: 'removed' as const }
            : item,
        ),
      );
    } catch (cause) {
      const message =
        cause instanceof ApiError
          ? serverErrorMessage(cause.status, cause.details)
          : null;
      setError(message ?? 'Member could not be removed.');
    } finally {
      setBusyId(null);
    }
  }

  return { busyId, confirmId, error, confirm: setConfirmId, remove };
}
