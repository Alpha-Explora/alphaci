import {
  doneText,
  nameProblem,
  renameArchiveError,
  type RenameArchiveTarget,
} from '@/features/groups/rename-archive/model/rename-archive-rules';
import { ApiError } from '@/shared/api/request';

const repository: RenameArchiveTarget = {
  kind: 'repository',
  id: 'r-1',
  name: 'api',
};
const project: RenameArchiveTarget = {
  kind: 'project',
  id: 'p-1',
  name: 'Shop',
};

describe('rename and archive rules', () => {
  it.each(['', '  ', 'api', ' api '])('does not save %j', (value) => {
    expect(nameProblem(repository, value)).toBe('');
  });

  it.each(['pay ments', 'a/b', '..', 'ñame'])(
    'explains why GitHub would refuse %j',
    (value) => {
      expect(nameProblem(repository, value)).toMatch(/letters, numbers/);
    },
  );

  it('accepts a repository name, and any words for a Project', () => {
    expect(nameProblem(repository, 'payments-api.v2')).toBeNull();
    expect(nameProblem(project, 'Shop & checkout')).toBeNull();
    expect(nameProblem(project, 'x'.repeat(201))).toBe('');
  });

  it('says what happened', () => {
    expect(doneText('rename', repository, 'payments')).toBe(
      'Renamed api to payments.',
    );
    expect(doneText('restore', project, '')).toBe('Restored Shop.');
  });

  it("shows the server's own words for a refusal, and plain ones otherwise", () => {
    expect(renameArchiveError(new ApiError('Name is taken.', 409))).toBe(
      'Name is taken.',
    );
    expect(renameArchiveError(new ApiError('x', 404))).toMatch(/Refresh/);
    expect(renameArchiveError(new Error('boom'))).toMatch(/did not work/);
  });
});
