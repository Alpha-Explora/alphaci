import { existsSync, writeFileSync } from 'node:fs';

import { BASELINE_PATH, readBaseline } from './comment-baseline.mjs';
import { listSourceFiles, proseComments, readSource } from './comment-scan.mjs';

const update = process.argv.includes('--update');
const seeding = update && !existsSync(BASELINE_PATH);

const counts = {};
for (const path of listSourceFiles()) {
  const count = proseComments(readSource(path), path).length;
  if (count > 0) counts[path] = count;
}

const baseline = seeding ? counts : readBaseline();
const over = [];
const under = [];
for (const [path, count] of Object.entries(counts)) {
  const allowed = baseline[path] ?? 0;
  if (count > allowed)
    over.push(
      `${path}: ${count} prose comments, the baseline allows ${allowed}`,
    );
  else if (count < allowed) under.push(path);
}
for (const path of Object.keys(baseline)) {
  if (!(path in counts)) under.push(path);
}

if (update) {
  const banked = {};
  for (const path of Object.keys(baseline).sort()) {
    const count = Math.min(counts[path] ?? 0, baseline[path]);
    if (count > 0) banked[path] = count;
  }
  writeFileSync(BASELINE_PATH, `${JSON.stringify(banked, null, 2)}\n`);
  const total = Object.values(banked).reduce((sum, count) => sum + count, 0);
  console.log(
    `Banked: ${total} prose comments in ${Object.keys(banked).length} files.`,
  );
}

if (over.length) {
  console.error(
    `New code adds no prose comments. Delete these, or move a decision into an ADR (see .claude/skills/delete-comment/SKILL.md):\n  ${over.join('\n  ')}`,
  );
  process.exit(1);
}
if (under.length && !update) {
  console.error(
    `${under.length} files have fewer prose comments than the baseline. Bank the reduction:\n  npm run check:comments -- --update`,
  );
  process.exit(1);
}
const total = Object.values(counts).reduce((sum, count) => sum + count, 0);
console.log(
  `check:comments: ${total} prose comments in ${Object.keys(counts).length} files, none above the baseline.`,
);
