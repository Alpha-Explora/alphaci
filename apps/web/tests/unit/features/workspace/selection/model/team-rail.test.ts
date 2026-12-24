import {
  railTeams,
  TEAM_COLOR_COUNT,
  teamColorIndex,
  teamInitials,
} from '../../../../../../src/features/workspace/selection/model/team-rail';

describe('team column rules', () => {
  it.each([
    ['Internal Testing', 'IT'],
    ['cosmo', 'C'],
    ['data-platform squad', 'DP'],
    ['  ', '?'],
  ])('shortens %p to %p', (name, initials) => {
    expect(teamInitials(name)).toBe(initials);
  });

  it('gives a team the same colour every time, from the six', () => {
    const ids = Array.from({ length: 60 }, (_, index) => `team-${index}`);
    const colors = ids.map(teamColorIndex);
    expect(ids.map(teamColorIndex)).toEqual(colors);
    expect(new Set(colors).size).toBe(TEAM_COLOR_COUNT);
    expect(Math.min(...colors)).toBe(1);
    expect(Math.max(...colors)).toBe(TEAM_COLOR_COUNT);
  });

  it('sorts by name, whatever the case, counting numbers as numbers', () => {
    const teams = [
      { id: '3', name: 'Team 10' },
      { id: '1', name: 'team 2' },
      { id: '2', name: 'Another' },
    ];
    expect(railTeams(teams).map((team) => team.name)).toEqual([
      'Another',
      'team 2',
      'Team 10',
    ]);
  });
});
