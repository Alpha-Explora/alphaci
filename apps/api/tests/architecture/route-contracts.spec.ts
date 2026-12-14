import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { ROUTE_CONTRACTS } from '../e2e/support/contracts/routes';

const lines = (path: string): string[] =>
  readFileSync(path, 'utf8').split(/\r?\n/).filter(Boolean);

const INVENTORY = resolve(
  __dirname,
  '../../architecture/route-inventory.baseline.txt',
);
const BASELINE = resolve(__dirname, 'route-contracts.baseline.txt');

const inventory = lines(INVENTORY);
const declared = new Set<string>(Object.keys(ROUTE_CONTRACTS));
const undeclared = inventory.filter((route) => !declared.has(route));

if (process.env['UPDATE_ROUTE_CONTRACTS_BASELINE'] === '1') {
  writeFileSync(BASELINE, `${undeclared.join('\n')}\n`);
}
const baseline = new Set(lines(BASELINE));

describe('route contracts', () => {
  it('declares a contract for every route, or lists it as not yet declared', () => {
    expect(undeclared.filter((route) => !baseline.has(route))).toEqual([]);
  });

  it('keeps the baseline to routes that exist and still lack a contract', () => {
    expect(
      [...baseline].filter((route) => !undeclared.includes(route)),
    ).toEqual([]);
  });

  it('declares contracts only for routes that exist', () => {
    expect([...declared].filter((route) => !inventory.includes(route))).toEqual(
      [],
    );
  });
});
