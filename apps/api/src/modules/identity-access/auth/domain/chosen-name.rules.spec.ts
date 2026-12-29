import { cleanChosenName, isUsableName } from './chosen-name.rules';

describe('a chosen name', () => {
  it('is trimmed, and nothing typed means no chosen name', () => {
    expect(cleanChosenName('  Lloyd   Lim ')).toBe('Lloyd Lim');
    expect(cleanChosenName('   ')).toBeNull();
    expect(cleanChosenName(null)).toBeNull();
  });

  it.each([
    'Lloyd Lim',
    'José',
    '李小龙',
    "Miguel O'Hara-Cruz",
    'x'.repeat(60),
  ])('takes %s', (name) => {
    expect(isUsableName(name)).toBe(true);
  });

  it.each(['123', '...', 'x'.repeat(61), 'Lloyd\u202EmiL', 'a\u200Bb'])(
    'refuses %j',
    (name) => {
      expect(isUsableName(name)).toBe(false);
    },
  );
});
