import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const css = readFileSync(
  resolve(__dirname, '../../../../src/shared/styles/tokens.css'),
  'utf8',
);
const lightStart = css.indexOf("[data-theme='light'] {");

function tokens(block: string): Record<string, string> {
  return Object.fromEntries(
    [...block.matchAll(/(--[a-z0-9-]+):\s*([^;]+);/g)].map((match) => [
      match[1],
      match[2].trim(),
    ]),
  );
}

const dark = tokens(css.slice(0, lightStart));
const THEMES = {
  dark,
  light: { ...dark, ...tokens(css.slice(lightStart)) },
};

function luminance(hex: string): number {
  const full =
    hex.length === 4
      ? hex.replace(/[0-9a-f]/gi, (digit) => digit + digit)
      : hex;
  const [red, green, blue] = [1, 3, 5].map((start) => {
    const channel = Number.parseInt(full.slice(start, start + 2), 16) / 255;
    return channel <= 0.04045
      ? channel / 12.92
      : ((channel + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
}

function contrast(first: string, second: string): number {
  const [low, high] = [luminance(first), luminance(second)].sort(
    (a, b) => a - b,
  );
  return (high + 0.05) / (low + 0.05);
}

const SURFACES = ['--bg-panel', '--layer-0', '--layer-1', '--layer-2'];
const CARDS = ['--layer-1'];
const PAIRS: Array<[string, string[], number]> = [
  ['--text-primary', SURFACES, 4.5],
  ['--text-secondary', SURFACES, 4.5],
  ['--text-muted', SURFACES, 4.5],
  ['--brand', SURFACES, 4.5],
  ['--success', CARDS, 4.5],
  ['--accent-steel', CARDS, 4.5],
  ['--warning', CARDS, 4.5],
  ['--danger', CARDS, 4.5],
  ['--border-control', SURFACES, 3],
  ['--on-brand', ['--brand-strong', '--brand-strong-hover'], 4.5],
  ['--on-team', [1, 2, 3, 4, 5, 6].map((team) => '--team-' + team), 4.5],
  ...['brand', 'success', 'running', 'warning', 'danger'].map(
    (name): [string, string[], number] => [
      `--status-${name}-text`,
      [`--status-${name}-tint`],
      4.5,
    ],
  ),
];

describe.each(Object.entries(THEMES))('%s theme contrast', (_, theme) => {
  it.each(
    PAIRS.flatMap(([text, surfaces, minimum]) =>
      surfaces.map((surface) => [text, surface, minimum] as const),
    ),
  )('%s on %s is at least %s:1', (text, surface, minimum) => {
    expect(contrast(theme[text], theme[surface])).toBeGreaterThanOrEqual(
      minimum,
    );
  });
});
