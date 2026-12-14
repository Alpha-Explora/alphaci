import { writeFileSync } from 'node:fs';
import { join } from 'node:path';

import {
  REPO_ROOT,
  listSourceFiles,
  proseComments,
  readSource,
} from './comment-scan.mjs';

const USAGE = `Usage:
  node scripts/comments/delete-comments.mjs <file:line>...   delete the prose comments starting on those lines
  node scripts/comments/delete-comments.mjs --all <path>...  delete every prose comment under those paths
Then run Prettier on the files: it removes the blank lines a deletion leaves.`;

function parseTargets(args) {
  if (args[0] === '--all') {
    return new Map(listSourceFiles(args.slice(1)).map((path) => [path, null]));
  }
  const targets = new Map();
  for (const arg of args) {
    const match = /^(.+):(\d+)$/.exec(arg.replaceAll('\\', '/'));
    if (!match) throw new Error(`Not file:line: ${arg}\n${USAGE}`);
    const [, path, line] = match;
    const lines = targets.get(path) ?? new Set();
    lines.add(Number(line));
    targets.set(path, lines);
  }
  return targets;
}

function isBlank(character) {
  return character === ' ' || character === '\t';
}

function cutRange(text, comment) {
  if (comment.ownLines) {
    const start = text.lastIndexOf('\n', comment.start - 1) + 1;
    const newline = text.indexOf('\n', comment.end);
    return { start, end: newline === -1 ? text.length : newline + 1 };
  }
  let start = comment.start;
  let end = comment.end;
  while (start > 0 && isBlank(text[start - 1])) start -= 1;
  const endsLine =
    end >= text.length || text[end] === '\n' || text[end] === '\r';
  if (!endsLine) {
    start = comment.start;
    while (end < text.length && isBlank(text[end])) end += 1;
  }
  return { start, end };
}

const args = process.argv.slice(2);
if (args.length === 0) {
  console.error(USAGE);
  process.exit(1);
}

let deleted = 0;
const missing = [];
for (const [path, lines] of parseTargets(args)) {
  const text = readSource(path);
  const comments = proseComments(text, path).filter(
    (comment) => lines === null || lines.has(comment.line),
  );
  for (const line of lines ?? []) {
    if (!comments.some((comment) => comment.line === line))
      missing.push(`${path}:${line}`);
  }
  if (comments.length === 0) continue;
  let next = text;
  let cutFrom = Infinity;
  for (const comment of [...comments].reverse()) {
    if (comment.end > cutFrom) continue;
    const { start, end } = cutRange(next, comment);
    next = next.slice(0, start) + next.slice(end);
    cutFrom = start;
    deleted += 1;
  }
  writeFileSync(join(REPO_ROOT, path), next.replace(/^\n+/, ''));
}

console.log(`Deleted ${deleted} comments.`);
if (missing.length) {
  console.error(`No prose comment starts on: ${missing.join(', ')}`);
  process.exit(1);
}
