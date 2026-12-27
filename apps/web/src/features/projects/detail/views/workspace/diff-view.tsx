'use client';

import { useMemo, type ReactNode } from 'react';

import {
  pairSplitRows,
  parseUnifiedDiff,
  type DiffFile,
  type DiffLine,
  type DiffMode,
} from '../../model/unified-diff';
import { useDiffMode } from '../../view-models/use-diff-mode';

const OPEN_FILE_LIMIT = 20;
const OPEN_CHANGE_LIMIT = 400;

const MARKER: Record<DiffLine['kind'], string> = {
  add: '+',
  del: '−',
  context: ' ',
  hunk: '',
  note: '',
};

const SPOKEN: Record<DiffLine['kind'], string> = {
  add: 'added',
  del: 'removed',
  context: '',
  hunk: '',
  note: '',
};

export function DiffView({
  files,
  truncated = false,
  heading,
}: Readonly<{
  files: DiffFile[];
  truncated?: boolean;
  heading?: ReactNode;
}>) {
  const [mode, setMode] = useDiffMode();
  if (files.length === 0) {
    return <p className="ws-hint">No files changed.</p>;
  }

  const openByDefault = files.length <= OPEN_FILE_LIMIT;

  return (
    <div className="ws-diffview">
      <div className="ws-diffview__head">
        {heading}
        <div className="ws-diffmode" role="group" aria-label="Diff layout">
          {(['unified', 'split'] as const).map((option) => (
            <button
              key={option}
              type="button"
              className="ws-diffmode__option"
              aria-pressed={mode === option}
              onClick={() => setMode(option)}
            >
              {option === 'unified' ? 'Unified' : 'Side by side'}
            </button>
          ))}
        </div>
      </div>
      {truncated && (
        <p className="ws-hint">
          GitHub lists only the first {files.length} changed files of a
          comparison this large. The pull request will contain all of them.
        </p>
      )}
      <ul className="ws-files">
        {files.map((file) => (
          <DiffFileBlock
            key={file.filename}
            file={file}
            mode={mode}
            open={
              openByDefault &&
              file.additions + file.deletions <= OPEN_CHANGE_LIMIT
            }
          />
        ))}
      </ul>
    </div>
  );
}

function DiffFileBlock({
  file,
  open,
  mode,
}: Readonly<{ file: DiffFile; open: boolean; mode: DiffMode }>) {
  const lines = useMemo(
    () => (file.patch ? parseUnifiedDiff(file.patch) : []),
    [file.patch],
  );

  return (
    <li className="ws-file-row">
      <details className="ws-difffile" open={open}>
        <summary className="ws-file-row__head">
          <span className="ws-file-row__name">
            {file.filename}
            {file.status === 'modified' ? null : (
              <span className="ws-file-row__status"> {file.status}</span>
            )}
          </span>
          <span className="ws-file-row__counts">
            <span className="ws-add">+{file.additions}</span>{' '}
            <span className="ws-del">−{file.deletions}</span>
          </span>
        </summary>
        {file.patch ? (
          <div className="ws-difftable__scroll">
            {mode === 'split' ? (
              <SplitTable lines={lines} />
            ) : (
              <table className="ws-difftable">
                <tbody>
                  {lines.map((line, index) => (
                    <DiffRow key={index} line={line} />
                  ))}
                </tbody>
              </table>
            )}
          </div>
        ) : (
          <p className="ws-hint">
            Diff not shown — this file is binary, or the change is too large to
            display.
          </p>
        )}
      </details>
    </li>
  );
}

function SplitTable({ lines }: Readonly<{ lines: DiffLine[] }>) {
  const rows = useMemo(() => pairSplitRows(lines), [lines]);
  return (
    <table className="ws-difftable ws-difftable--split">
      <thead className="sr-only">
        <tr>
          <th scope="col">Base line</th>
          <th scope="col">Base</th>
          <th scope="col">Head line</th>
          <th scope="col">Head</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((row, index) =>
          row.kind === 'full' ? (
            <tr
              key={index}
              className={`ws-diffline ws-diffline--${row.line.kind}`}
            >
              <td className="ws-diffline__code" colSpan={4}>
                {row.line.kind === 'hunk'
                  ? `@@ ${row.line.text}`
                  : row.line.text}
              </td>
            </tr>
          ) : (
            <tr key={index} className="ws-diffline ws-diffline--split">
              <SplitCells line={row.left} side="old" />
              <SplitCells line={row.right} side="new" />
            </tr>
          ),
        )}
      </tbody>
    </table>
  );
}

function SplitCells({
  line,
  side,
}: Readonly<{ line: DiffLine | null; side: 'old' | 'new' }>) {
  if (!line) {
    return (
      <>
        <td
          className="ws-diffline__num ws-diffline__empty"
          aria-hidden="true"
        />
        <td
          className="ws-diffline__code ws-diffline__empty"
          aria-hidden="true"
        />
      </>
    );
  }
  const tone = line.kind === 'context' ? '' : ` ws-diffcell--${line.kind}`;
  return (
    <>
      <td className={`ws-diffline__num${tone}`}>
        {side === 'old' ? line.oldNumber : line.newNumber}
      </td>
      <td className={`ws-diffline__code${tone}`}>
        <span className="sr-only">{SPOKEN[line.kind]} </span>
        {line.text}
      </td>
    </>
  );
}

function DiffRow({ line }: Readonly<{ line: DiffLine }>) {
  if (line.kind === 'hunk' || line.kind === 'note') {
    return (
      <tr className={`ws-diffline ws-diffline--${line.kind}`}>
        <td className="ws-diffline__num" aria-hidden="true" />
        <td className="ws-diffline__num" aria-hidden="true" />
        <td className="ws-diffline__code" colSpan={2}>
          {line.kind === 'hunk' ? `@@ ${line.text}` : line.text}
        </td>
      </tr>
    );
  }

  return (
    <tr className={`ws-diffline ws-diffline--${line.kind}`}>
      <td className="ws-diffline__num">{line.oldNumber ?? ''}</td>
      <td className="ws-diffline__num">{line.newNumber ?? ''}</td>
      <td className="ws-diffline__marker">
        <span aria-hidden="true">{MARKER[line.kind]}</span>
        <span className="sr-only">{SPOKEN[line.kind]}</span>
      </td>
      <td className="ws-diffline__code">{line.text}</td>
    </tr>
  );
}
