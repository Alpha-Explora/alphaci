import { pageWorkspaceToSelect } from '../../../../../../src/features/workspace/selection/model/page-workspace-rules';

const MINE = [{ id: 't-1' }, { id: 't-2' }];
const OTHERS = [{ id: 't-9' }];

describe('pageWorkspaceToSelect', () => {
  const members = { items: MINE };
  const select = (
    overrides: Partial<Parameters<typeof pageWorkspaceToSelect>[0]>,
  ) =>
    pageWorkspaceToSelect({
      pageWorkspaceId: 't-2',
      appliedFor: null,
      members,
      others: [],
      ...overrides,
    });

  it("names the page's team once the team column lists it", () => {
    expect(select({})).toBe('t-2');
    expect(select({ pageWorkspaceId: 't-9', others: OTHERS })).toBe('t-9');
  });

  it('waits while the team or the lists are unknown', () => {
    expect(select({ pageWorkspaceId: null })).toBeNull();
    expect(select({ pageWorkspaceId: undefined })).toBeNull();
    expect(select({ members: null })).toBeNull();
  });

  it('never re-applies the team already applied', () => {
    expect(select({ appliedFor: 't-2' })).toBeNull();
  });

  it('skips a team that is not listed', () => {
    expect(select({ pageWorkspaceId: 't-404' })).toBeNull();
    expect(select({ pageWorkspaceId: 't-9' })).toBeNull();
  });
});
