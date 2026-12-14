import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';

import { AssignmentPanel } from '../../../../../../src/features/groups/workspace/views/assignment-panel';
import type {
  RepositoryAccessStatus,
  RepositoryAssignment,
} from '../../../../../../src/shared/api/contracts';

jest.mock('../../../../../../src/features/groups/data/hierarchy-api', () => ({
  reconcileRepositoryAssignment: jest.fn(),
  removeRepositoryAssignment: jest.fn(),
}));

const assignment: RepositoryAssignment = {
  id: 'a1',
  repositoryId: 'r1',
  userId: 'user-uuid-1',
  accessLevel: 'write',
  desiredState: 'assigned',
  effectiveState: 'active',
  status: 'active',
  assignedBy: 'lead-1',
  createdAt: '2026-12-01T00:00:00Z',
  updatedAt: '2026-12-01T00:00:00Z',
};

function accessRow(
  overrides: Partial<RepositoryAccessStatus> = {},
): RepositoryAccessStatus {
  return {
    assignmentId: 'a1',
    repositoryId: 'r1',
    userId: 'user-uuid-1',
    login: 'octocat',
    name: 'Mona Lisa',
    desiredState: 'assigned',
    effectiveState: 'active',
    status: 'active',
    syncState: 'verified',
    githubTeamSlug: 'team-r1',
    lastError: null,
    retryCount: 0,
    lastSyncedAt: null,
    isHighPriorityFailure: false,
    ...overrides,
  };
}

describe('AssignmentPanel', () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
  });

  function renderPanel(accessStatus: RepositoryAccessStatus[]) {
    act(() => {
      root.render(
        <AssignmentPanel
          repositoryId="r1"
          assignments={[assignment]}
          accessStatus={accessStatus}
          canManage={false}
          githubSyncLive
          onAssignmentsChange={() => undefined}
        />,
      );
    });
  }

  it('names each assigned person from the access status the API sends', () => {
    renderPanel([accessRow()]);
    expect(container.textContent).toContain('Mona Lisa');
    expect(container.textContent).not.toContain('user-uuid-1');
  });

  it('falls back to the login when the person has no display name', () => {
    renderPanel([accessRow({ name: null })]);
    expect(container.textContent).toContain('octocat');
  });
});
