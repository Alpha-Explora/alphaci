import type {
  ProjectQaRun,
  ProjectQaRunItem,
} from '@/features/checklists/model/project-run-types';
import { verdictsBySourceItem } from '@/features/checklists/model/story-verdict-rules';

const item = (sourceItemId: string | null) =>
  ({ sourceItemId, status: 'failed' }) as ProjectQaRunItem;
const run = (items: ProjectQaRunItem[]) => ({ items }) as ProjectQaRun;

describe('verdictsBySourceItem', () => {
  it("keys QA's verdicts by the story each run item was taken from", () => {
    const found = verdictsBySourceItem(run([item('story-1'), item(null)]));
    expect([...found.keys()]).toEqual(['story-1']);
  });

  it('has none without a run', () => {
    expect(verdictsBySourceItem(null).size).toBe(0);
  });
});
