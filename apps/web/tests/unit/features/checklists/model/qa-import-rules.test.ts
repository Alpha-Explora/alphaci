import {
  hasBlankGroups,
  initialMapping,
  previewImport,
  storyImportMessage,
  storyRows,
} from '../../../../../src/features/checklists/model/qa-import-rules';
const sheet = {
  name: 'Features',
  headers: ['Feature', 'User story', 'Acceptance criteria'],
  rows: [
    ['Account', 'Sign in', 'Profile shown'],
    ['', 'Sign out', 'Login shown'],
  ],
};
const full = {
  name: 'Backlog',
  headers: ['Epic', 'Summary', 'Criteria', 'Priority', 'Due date'],
  rows: [
    ['Account', 'Sign in', '', 'HIGH', '2027-01-31T00:00:00.000Z'],
    ['Account', 'Sign out', 'Login shown', '', ''],
  ],
};
const preview = (rows: string[][]) =>
  previewImport(
    { ...full, rows },
    initialMapping(full, 'requirements'),
    'requirements',
    false,
  );
describe('Grouped checklist imports', () => {
  it('fills a blank Feature from the row above only when asked', () => {
    const mapping = initialMapping(sheet, 'requirements');
    expect(hasBlankGroups(sheet, mapping)).toBe(true);
    expect(hasBlankGroups(full, initialMapping(full, 'requirements'))).toBe(
      false,
    );
    expect(previewImport(sheet, mapping, 'requirements', false).errors).toEqual(
      ['Row 3: Feature missing.'],
    );
    const result = previewImport(sheet, mapping, 'requirements', true);
    expect(result.errors).toEqual([]);
    expect(storyRows(result.rows)).toEqual([
      {
        feature: 'Account',
        title: 'Sign in',
        acceptanceCriteria: 'Profile shown',
        priority: null,
        dueDate: null,
      },
      {
        feature: 'Account',
        title: 'Sign out',
        acceptanceCriteria: 'Login shown',
        priority: null,
        dueDate: null,
      },
    ]);
  });
  it('reads the priority and the due date of a story', () => {
    expect(storyRows(preview(full.rows).rows)).toEqual([
      {
        feature: 'Account',
        title: 'Sign in',
        acceptanceCriteria: null,
        priority: 'high',
        dueDate: '2027-01-31',
      },
      {
        feature: 'Account',
        title: 'Sign out',
        acceptanceCriteria: 'Login shown',
        priority: null,
        dueDate: null,
      },
    ]);
    expect(
      preview([
        ['Account', 'A', '', 'soon', ''],
        ['Account', 'B', '', '', 'next week'],
        ['Account', 'C', '', '', '2027-02-31'],
      ]).errors,
    ).toEqual([
      'Row 2: Priority must be low, medium, high or urgent.',
      'Row 3: Write the due date as YYYY-MM-DD.',
      'Row 4: Write the due date as YYYY-MM-DD.',
    ]);
  });
  it('reads dates the way the rest of the column writes them, and never guesses', () => {
    const dates = (...values: string[]) => {
      const { rows, errors } = preview(
        values.map((value, index) => [
          'Account',
          `S${String(index)}`,
          '',
          '',
          value,
        ]),
      );
      return { dates: rows.map(({ dueDate }) => dueDate), errors };
    };
    expect(dates('31/01/2027', '5/2/2027').dates).toEqual([
      '2027-01-31',
      '2027-02-05',
    ]);
    expect(dates('01/31/2027', '5/2/2027').dates).toEqual([
      '2027-01-31',
      '2027-05-02',
    ]);
    expect(dates('05/05/2027').dates).toEqual(['2027-05-05']);
    expect(dates('05/02/2027').errors).toEqual([
      'Row 2: "05/02/2027" could be day first or month first. Write the due date as YYYY-MM-DD.',
    ]);
    expect(dates('31/01/2027', '01/31/2027').errors).toHaveLength(2);
  });
  it('names the Feature that is too large and refuses too many', () => {
    const rows = (features: number, stories: number) =>
      Array.from({ length: features * stories }, (_, index) => [
        `Feature ${String(index % features)}`,
        `Story ${String(index)}`,
      ]);
    expect(preview(rows(1, 201)).errors).toEqual([
      '"Feature 0" has more than 200 stories.',
    ]);
    expect(preview(rows(21, 1)).errors).toEqual([
      'Import at most 20 Features at a time.',
    ]);
    expect(preview([]).errors).toEqual(['This sheet has no rows to import.']);
  });
  it('says what was added and what was already there', () => {
    expect(storyImportMessage({ added: 5, skipped: 2, newFeatures: 1 })).toBe(
      '5 stories added, with 1 new Feature. 2 were already on the Board and stay as before.',
    );
    expect(storyImportMessage({ added: 1, skipped: 1, newFeatures: 0 })).toBe(
      '1 story added. 1 was already on the Board and stays as before.',
    );
    expect(storyImportMessage({ added: 0, skipped: 3, newFeatures: 0 })).toBe(
      'Nothing to add. These 3 stories are already on the Board.',
    );
  });
  it('rejects ambiguous column mappings, duplicates and overlong fields', () => {
    expect(
      previewImport(
        sheet,
        { group: 0, title: 0, details: -1 },
        'requirements',
        true,
      ).errors,
    ).toHaveLength(1);
    const duplicates = {
      ...sheet,
      rows: [
        ['Account', 'Sign in', 'ok'],
        ['account', 'sign IN', 'different'],
      ],
    };
    expect(
      previewImport(
        duplicates,
        initialMapping(sheet, 'requirements'),
        'requirements',
        false,
      ).errors[0],
    ).toContain('duplicate');
    expect(
      previewImport(
        { ...sheet, rows: [['Account', 'x'.repeat(301)]] },
        initialMapping(sheet, 'requirements'),
        'requirements',
        false,
      ).errors[0],
    ).toBe('Row 2: User story is longer than 300 characters.');
  });
  it('groups test cases without interpreting statuses or formulas', () => {
    const cases = {
      name: 'Cases',
      headers: ['Category', 'Test case', 'Expected result', 'Status'],
      rows: [['Happy', 'Login', '@literal', 'passed']],
    };
    expect(
      previewImport(
        cases,
        initialMapping(cases, 'test-cases'),
        'test-cases',
        false,
      ).rows,
    ).toEqual([
      { row: 2, group: 'Happy', title: 'Login', details: '@literal' },
    ]);
  });
});
