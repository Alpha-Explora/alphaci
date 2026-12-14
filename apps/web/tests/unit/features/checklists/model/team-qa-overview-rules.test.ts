import { normalizeTeamQaOverview } from '../../../../../src/features/checklists/model/team-qa-overview-rules';
import {
  overviewGroupWire,
  overviewRequirementWire,
} from '../requirement-fixtures';

const requirement = overviewRequirementWire();
const group = overviewGroupWire();

describe('normalizeTeamQaOverview', () => {
  it('reads every field the API sends', () => {
    const overview = normalizeTeamQaOverview({
      groups: [group],
      permissions: { canManage: true },
    });
    const [project] = overview.projects;
    expect(project.deliveryProject).toEqual({ id: 'dp-1', name: 'Storefront' });
    expect(project.requirements[0]).toEqual(requirement);
    expect(project.latestRun).toEqual(group.latestRun);
    expect(project.counts).toEqual(group.counts);
    expect(project.promotion).toEqual(group.promotion);
    expect(project.iteration).toEqual(group.iteration);
    expect(project.viewerMembership).toBe('developer');
  });

  it('keeps a Project without a run, promotion or version', () => {
    const overview = normalizeTeamQaOverview({
      groups: [
        {
          ...group,
          latestRun: null,
          promotion: null,
          iteration: null,
          viewerMembership: null,
        },
      ],
      permissions: { canManage: false },
    });
    const [project] = overview.projects;
    expect(project.latestRun).toBeNull();
    expect(project.promotion).toBeNull();
    expect(project.iteration).toBeNull();
    expect(project.viewerMembership).toBeNull();
  });
});
