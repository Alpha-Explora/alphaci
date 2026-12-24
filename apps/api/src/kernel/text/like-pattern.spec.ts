import { likeContains } from './like-pattern';

describe('likeContains', () => {
  it('matches the text anywhere, wildcards taken literally', () => {
    expect(likeContains('saved card')).toBe('%saved card%');
    expect(likeContains('100%_\\')).toBe('%100\\%\\_\\\\%');
  });
});
