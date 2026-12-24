import {
  myQaItemsSummaryTotal,
  projectMyItemsSummary,
  summaryChipLabel,
} from '../../../../../src/features/checklists/model/my-qa-items-summary-rules';
import type { ProjectMyItems } from '../../../../../src/features/checklists/model/project-run-types';
import {
  REPOSITORY_SCOPE,
  withProjectOnPage,
  type QaScope,
} from '../../../../../src/features/checklists/model/qa-scope';

function feed(count: number): ProjectMyItems['returned'] {
  return Array.from({ length: count }, (_, index) => ({
    item: { id: `i-${index}` },
  })) as unknown as ProjectMyItems['returned'];
}

const PROJECT_SCOPE: QaScope = {
  kind: 'project',
  deliveryProjectId: 'dp-1',
  projectName: 'Checkout',
  projectHref: '/workflows?group=g-1&project=dp-1',
};

describe('projectMyItemsSummary', () => {
  it('counts each server bucket', () => {
    const counts = projectMyItemsSummary({
      returned: feed(2),
      inProgress: feed(1),
      todo: feed(4),
      readyForQa: feed(0),
    });
    expect(counts).toEqual({
      returned: 2,
      inProgress: 1,
      todo: 4,
      readyForQa: 0,
    });
    expect(myQaItemsSummaryTotal(counts)).toBe(7);
  });
});

describe('summaryChipLabel', () => {
  it('uses the short bucket names', () => {
    expect(
      ['returned', 'inProgress', 'todo', 'readyForQa'].map((b) =>
        summaryChipLabel(b as never),
      ),
    ).toEqual(['Returned', 'In progress', 'To do', 'Ready for QA']);
  });
});
