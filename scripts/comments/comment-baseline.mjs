import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { REPO_ROOT } from './comment-scan.mjs';

export const BASELINE_PATH = join(
  REPO_ROOT,
  'scripts',
  'comments',
  'comments.baseline.json',
);

export function readBaseline() {
  if (!existsSync(BASELINE_PATH)) return {};
  return JSON.parse(readFileSync(BASELINE_PATH, 'utf8'));
}
