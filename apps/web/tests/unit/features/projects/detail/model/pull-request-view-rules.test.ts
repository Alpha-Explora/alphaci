import { changeTotals } from '../../../../../../src/features/projects/detail/model/pull-request-view-rules';

const files = [
  { additions: 3, deletions: 1 },
  { additions: 2, deletions: 0 },
];

describe('changeTotals', () => {
  it("uses GitHub's own totals, which count files that are not listed", () => {
    expect(
      changeTotals(files, {
        changedFiles: 1200,
        additions: 900,
        deletions: 40,
      }),
    ).toEqual({ count: 1200, additions: 900, deletions: 40 });
  });

  it('adds up the listed files when GitHub reports no totals', () => {
    const added = { count: 2, additions: 5, deletions: 1 };
    expect(changeTotals(files)).toEqual(added);
    expect(
      changeTotals(files, {
        changedFiles: null,
        additions: null,
        deletions: null,
      }),
    ).toEqual(added);
  });
});
