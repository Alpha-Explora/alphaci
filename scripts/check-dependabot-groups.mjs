#!/usr/bin/env node
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { load } from 'js-yaml';

const file = path.resolve(
  import.meta.dirname,
  '..',
  '.github',
  'dependabot.yml',
);
const config = load(readFileSync(file, 'utf8'));

const problems = [];
for (const update of config.updates ?? []) {
  const groups = Object.entries(update.groups ?? {});
  const wildcards = groups
    .filter(([, rules]) => !rules['dependency-type'])
    .flatMap(([name, rules]) =>
      (rules.patterns ?? [])
        .filter((p) => p.includes('*') && p !== '*')
        .map((p) => [name, p]),
    );
  for (const [catchAll, rules] of groups) {
    if (!rules['dependency-type']) continue;
    const excluded = new Set(rules['exclude-patterns'] ?? []);
    for (const [group, pattern] of wildcards) {
      if (!excluded.has(pattern)) {
        problems.push(
          `${update['package-ecosystem']}: '${pattern}' (group ${group}) is missing from ` +
            `the exclude-patterns of ${catchAll}`,
        );
      }
    }
  }
}

if (problems.length > 0) {
  console.error(`check:dependabot: ${file}`);
  for (const problem of problems) console.error(`  ${problem}`);
  console.error(
    'Dependabot would put these packages in the catch-all group instead. Add each pattern ' +
      "to that group's exclude-patterns.",
  );
  process.exit(1);
}
console.log('check:dependabot: every wildcard group can receive its updates.');
