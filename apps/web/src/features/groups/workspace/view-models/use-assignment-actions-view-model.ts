'use client';

import { useState } from 'react';

import {
  reconcileRepositoryAssignment,
  removeRepositoryAssignment,
} from '../../data/hierarchy-api';
import type { RepositoryAssignment } from '../../data/hierarchy-contracts';

export interface AssignmentActionsViewModel {
  /** `busy` while one row's action runs; `error` after one failed. */
  status: 'idle' | 'busy' | 'error';
  busyId: string | null;
  error: string | null;
  remove: (assignment: RepositoryAssignment) => Promise<void>;
  reconcile: (assignment: RepositoryAssignment) => Promise<void>;
}

/** Revoking or repairing one repository assignment, one row at a time. */
export function useAssignmentActionsViewModel({
  repositoryId,
  onAssignmentsChange,
}: Readonly<{
  repositoryId: string;
  onAssignmentsChange: (
    updater: (current: RepositoryAssignment[]) => RepositoryAssignment[],
  ) => void;
}>): AssignmentActionsViewModel {
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function run(
    assignment: RepositoryAssignment,
    action: (
      repositoryId: string,
      assignmentId: string,
    ) => Promise<RepositoryAssignment>,
    failure: string,
  ) {
    setBusyId(assignment.id);
    setError(null);
    try {
      const updated = await action(repositoryId, assignment.id);
      onAssignmentsChange((current) =>
        current.map((item) => (item.id === updated.id ? updated : item)),
      );
    } catch {
      setError(failure);
    } finally {
      setBusyId(null);
    }
  }

  return {
    status: busyId ? 'busy' : error ? 'error' : 'idle',
    busyId,
    error,
    remove: (assignment) =>
      run(
        assignment,
        removeRepositoryAssignment,
        'The assignment could not be revoked.',
      ),
    reconcile: (assignment) =>
      run(
        assignment,
        reconcileRepositoryAssignment,
        'The repair could not be triggered.',
      ),
  };
}
