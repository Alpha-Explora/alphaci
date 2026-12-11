'use client';

import { useEffect, useState } from 'react';

import { useLatestRequestSequence } from '@/shared/async/latest-request-sequence';
import { ApiError } from '@/shared/api/request';

import {
  createRepositoryAssignment,
  getGroupMembers,
} from '../../data/hierarchy-api';
import type {
  GroupMember,
  RepositoryAssignment,
} from '../../data/hierarchy-contracts';
import { roleGateMessage } from '../../model/role-gate-rules';

export interface AssignDeveloperViewModel {
  userId: string;
  members: GroupMember[];
  loadingMembers: boolean;
  submitting: boolean;
  error: string | null;
  canSubmit: boolean;
  setUserId: (value: string) => void;
  submit: () => Promise<void>;
  close: () => void;
}

function assignmentFailure(cause: unknown): string {
  const gated = roleGateMessage(cause);
  if (gated) return gated;
  if (cause instanceof ApiError) {
    if (cause.status === 403)
      return "You're not allowed to assign access on this repository.";
    if (cause.status === 404)
      return "That user isn't an active member of this group.";
    if (cause.status === 409)
      return 'That member already has an assignment here.';
  }
  return 'The assignment could not be created. Please try again.';
}

/** Granting one active group member write access to a repository. */
export function useAssignDeveloperViewModel({
  open,
  groupId,
  repositoryId,
  onClose,
  onAssigned,
}: Readonly<{
  open: boolean;
  groupId: string;
  repositoryId: string;
  onClose: () => void;
  onAssigned: (assignment: RepositoryAssignment) => void;
}>): AssignDeveloperViewModel {
  const [userId, setUserId] = useState('');
  const [members, setMembers] = useState<GroupMember[]>([]);
  // Each opening reads the members again: closing starts a new opening, and
  // the list counts as loading until the read for this opening settles.
  const [opening, setOpening] = useState(0);
  const [settledKey, setSettledKey] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const requests = useLatestRequestSequence();
  const membersKey = `${groupId}#${opening}`;

  function reset() {
    setUserId('');
    setError(null);
    setOpening((value) => value + 1);
  }

  useEffect(() => {
    if (!open) return;
    const lease = requests.begin();
    getGroupMembers(groupId)
      .then((items) => {
        if (!lease.isCurrent()) return;
        setMembers(
          items.filter(
            (member) =>
              member.role === 'member' && member.memberStatus === 'active',
          ),
        );
      })
      .catch(() => {
        if (lease.isCurrent()) setError('Group members could not be loaded.');
      })
      .finally(() => {
        if (lease.isCurrent()) setSettledKey(membersKey);
      });
  }, [groupId, open, membersKey, requests]);

  async function submit() {
    const trimmed = userId.trim();
    if (!trimmed) {
      setError('Choose a group member to assign.');
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      // accessLevel defaults to 'write' — the only level defined this session.
      const assignment = await createRepositoryAssignment(repositoryId, {
        userId: trimmed,
      });
      onAssigned(assignment);
      reset();
      onClose();
    } catch (cause) {
      setError(assignmentFailure(cause));
    } finally {
      setSubmitting(false);
    }
  }

  return {
    userId,
    members,
    loadingMembers: open && settledKey !== membersKey,
    submitting,
    error,
    canSubmit: userId.trim().length > 0,
    setUserId,
    submit,
    close: () => {
      reset();
      onClose();
    },
  };
}
