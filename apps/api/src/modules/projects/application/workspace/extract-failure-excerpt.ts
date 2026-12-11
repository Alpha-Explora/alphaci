const TIMESTAMP = /^\d{4}-\d{2}-\d{2}T[\d:.]+Z\s?/;

/* eslint-disable no-control-regex */
const ANSI = /\u001b\[[0-9;]*m|\[\d+(;\d+)*m/g;
/* eslint-enable no-control-regex */

const GROUP_MARKER = /^##\[(group|endgroup)\]/;

const CLEANUP_MARKER = /^(Post job cleanup\.?|Cleaning up orphan processes)/;

export interface FailureExcerpt {
  lines: string[];
  truncated: boolean;
  foundErrorMarker: boolean;
}

export interface ExcerptOptions {
  contextLines?: number;
  maxLines?: number;
}

function clean(line: string): string {
  return line.replace(TIMESTAMP, '').replace(ANSI, '').trimEnd();
}

export function extractFailureExcerpt(
  rawLog: string,
  options: ExcerptOptions = {},
): FailureExcerpt {
  const contextLines = options.contextLines ?? 40;
  const maxLines = options.maxLines ?? 80;

  const cleaned = rawLog
    .split(/\r?\n/)
    .map(clean)
    .filter((line) => !GROUP_MARKER.test(line));

  const cleanupAt = cleaned.findIndex((line) => CLEANUP_MARKER.test(line));
  const body = cleanupAt > 0 ? cleaned.slice(0, cleanupAt) : cleaned;

  const errorIndexes = body
    .map((line, index) => (line.includes('##[error]') ? index : -1))
    .filter((index) => index !== -1);

  if (errorIndexes.length === 0) {
    const nonEmpty = trimBlank(body);
    const start = Math.max(0, nonEmpty.length - maxLines);
    return {
      lines: nonEmpty.slice(start),
      truncated: start > 0,
      foundErrorMarker: false,
    };
  }

  const lastError = errorIndexes[errorIndexes.length - 1]!;
  const firstError = errorIndexes[0]!;

  const preferredStart = Math.max(0, firstError - contextLines);
  const end = Math.min(body.length, lastError + 1);
  const start =
    end - preferredStart <= maxLines
      ? preferredStart
      : Math.max(0, end - maxLines);

  return {
    lines: trimBlank(body.slice(start, end)),
    truncated: start > 0,
    foundErrorMarker: true,
  };
}

function trimBlank(lines: string[]): string[] {
  let first = 0;
  let last = lines.length;
  while (first < last && lines[first]!.trim() === '') first += 1;
  while (last > first && lines[last - 1]!.trim() === '') last -= 1;
  return lines.slice(first, last);
}
