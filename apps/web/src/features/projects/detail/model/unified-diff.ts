export type DiffLineKind = 'hunk' | 'context' | 'add' | 'del' | 'note';

export interface DiffFile {
  filename: string;
  status: string;
  additions: number;
  deletions: number;
  patch: string | null;
}

export interface DiffLine {
  kind: DiffLineKind;
  text: string;
  oldNumber: number | null;
  newNumber: number | null;
}

const HUNK_HEADER = /^@@ -(\d+)(?:,\d+)? \+(\d+)(?:,\d+)? @@(.*)$/;

export function parseUnifiedDiff(patch: string): DiffLine[] {
  const lines: DiffLine[] = [];
  let oldLine = 0;
  let newLine = 0;

  for (const raw of patch.split('\n')) {
    const hunk = HUNK_HEADER.exec(raw);
    if (hunk) {
      oldLine = Number(hunk[1]);
      newLine = Number(hunk[2]);
      lines.push({
        kind: 'hunk',
        text: (hunk[3] ?? '').trim(),
        oldNumber: null,
        newNumber: null,
      });
      continue;
    }

    const marker = raw.charAt(0);
    const text = raw.slice(1);

    if (marker === '+') {
      lines.push({ kind: 'add', text, oldNumber: null, newNumber: newLine });
      newLine += 1;
    } else if (marker === '-') {
      lines.push({ kind: 'del', text, oldNumber: oldLine, newNumber: null });
      oldLine += 1;
    } else if (marker === '\\') {
      lines.push({
        kind: 'note',
        text: raw.slice(2),
        oldNumber: null,
        newNumber: null,
      });
    } else if (marker === ' ') {
      lines.push({
        kind: 'context',
        text,
        oldNumber: oldLine,
        newNumber: newLine,
      });
      oldLine += 1;
      newLine += 1;
    }
  }

  return lines;
}

export type SplitDiffRow =
  | { kind: 'full'; line: DiffLine }
  | { kind: 'pair'; left: DiffLine | null; right: DiffLine | null };

export function pairSplitRows(lines: readonly DiffLine[]): SplitDiffRow[] {
  const rows: SplitDiffRow[] = [];
  let dels: DiffLine[] = [];
  let adds: DiffLine[] = [];
  const flush = () => {
    const count = Math.max(dels.length, adds.length);
    for (let index = 0; index < count; index += 1) {
      rows.push({
        kind: 'pair',
        left: dels[index] ?? null,
        right: adds[index] ?? null,
      });
    }
    dels = [];
    adds = [];
  };
  for (const line of lines) {
    if (line.kind === 'del') {
      if (adds.length > 0) flush();
      dels.push(line);
    } else if (line.kind === 'add') {
      adds.push(line);
    } else {
      flush();
      rows.push(
        line.kind === 'context'
          ? { kind: 'pair', left: line, right: line }
          : { kind: 'full', line },
      );
    }
  }
  flush();
  return rows;
}

export type DiffMode = 'unified' | 'split';

export const DIFF_MODE_STORAGE_KEY = 'alphaci.diffMode';

export function readDiffMode(stored: string | null | undefined): DiffMode {
  return stored === 'split' ? 'split' : 'unified';
}
