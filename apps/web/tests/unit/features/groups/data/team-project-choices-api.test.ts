import { toTeamProjectChoices } from '../../../../../src/features/groups/data/team-project-choices-api';
import type { TeamProjectFolder } from '../../../../../src/shared/api/contracts';

function folder(deliveryProjectId: string, name: string): TeamProjectFolder {
  return {
    deliveryProjectId,
    systemId: 'sys-1',
    name,
    createdAt: '2026-09-20T00:00:00.000Z',
    featureCount: 0,
    repositories: [],
    archivedRepositories: [],
  };
}

describe('toTeamProjectChoices', () => {
  it('keeps each Project id and name, sorted by name', () => {
    expect(
      toTeamProjectChoices({
        folders: [folder('dp-2', 'payments'), folder('dp-1', 'Billing')],
      }),
    ).toEqual([
      { deliveryProjectId: 'dp-1', name: 'Billing' },
      { deliveryProjectId: 'dp-2', name: 'payments' },
    ]);
  });
});
