import type { Instance } from '../../../../../src/features/admin/model/admin-types';
import {
  duration,
  instancesSummary,
  outageText,
  problemsFirst,
  versionText,
} from '../../../../../src/features/admin/model/instance-rules';

const instance = (name: string, state: Instance['state']) =>
  ({ name, state }) as Instance;
const START = '2027-01-05T00:00:00.000Z';
const after = (minutes: number) =>
  new Date(new Date(START).getTime() + minutes * 60_000);

describe('instance rules', () => {
  it('puts problems first and keeps the order of the rest', () => {
    const sorted = problemsFirst([
      instance('a', 'working'),
      instance('b', 'problem'),
      instance('c', 'working'),
      instance('d', 'not_answering'),
    ]);
    expect(sorted.map(({ name }) => name)).toEqual(['d', 'b', 'a', 'c']);
  });

  it('counts what works', () => {
    expect(instancesSummary([])).toBe('Instances');
    expect(
      instancesSummary([instance('a', 'working'), instance('b', 'problem')]),
    ).toBe('1 of 2 working');
  });

  it.each([
    [0, 'less than a minute'],
    [1, '1 minute'],
    [59, '59 minutes'],
    [60, '1 hour'],
    [3 * 24 * 60, '3 days'],
  ])('writes %i minutes as %s', (minutes, expected) => {
    expect(duration(START, after(minutes))).toBe(expected);
  });

  it('says when a down time is not over', () => {
    const outage = { state: 'not_answering', startedAt: START } as const;
    expect(outageText({ ...outage, endedAt: null }, after(5))).toBe(
      'Not answering for 5 minutes so far',
    );
    expect(
      outageText({ ...outage, endedAt: after(90).toISOString() }, after(500)),
    ).toBe('Not answering for 1 hour');
  });

  it('shortens a commit and keeps a release number', () => {
    expect(versionText('ab'.repeat(20))).toBe('abababa');
    expect(versionText('v1.4.0')).toBe('v1.4.0');
  });
});
