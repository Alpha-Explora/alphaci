'use client';
import { Dialog } from '@/features/groups/workspace';
import {
  countGroups,
  IMPORT_FIELDS,
  importFileAccept,
  isRequired,
} from '../../model/qa-import-rules';
import type { ImportMode, ImportStory } from '../../model/qa-import-types';
import { useQaImportViewModel } from '../view-models/use-qa-import-view-model';
import './qa-import.css';

type Vm = ReturnType<typeof useQaImportViewModel>;
type Shown = Readonly<{ vm: Vm; mode: ImportMode }>;
const NO_STORIES: ImportStory[] = [];

const COPY = {
  requirements: {
    title: 'Import stories',
    file: 'File',
    formats: 'Excel, CSV or TSV, up to 1,000 rows.',
    fileName: 'stories-template.csv',
    template:
      'Feature,User story,Acceptance criteria,Priority,Due date\nCheckout,"As a shopper, I can pay with a saved card",The order is confirmed,high,2027-01-31\n',
    description:
      'Stories join the Feature they name, and a new Feature is created when there is none. A story that is already in its Feature is skipped.',
    row: ['story', 'stories'],
    group: ['Feature', 'Features'],
  },
  'test-cases': {
    title: 'Import test cases',
    file: 'File or Playwright tests',
    formats:
      'Excel, CSV or TSV, up to 1,000 rows, or a Playwright spec file or JSON report.',
    fileName: 'test-cases-template.csv',
    template:
      'Category,Test case,Expected result\nHappy path,Sign in with a saved password,The profile is displayed\n',
    description:
      'Identical cases are skipped, and a conflicting case stops the import. Open QA results need another look after new cases arrive. Signed-off reports stay as they are.',
    row: ['test case', 'test cases'],
    group: ['category', 'categories'],
  },
} as const;

function counted(count: number, [one, many]: readonly [string, string]) {
  return `${String(count)} ${count === 1 ? one : many}`;
}

function SheetPicker({ vm }: Readonly<{ vm: Vm }>) {
  if (vm.sheets.length < 2) return null;
  return (
    <label className="hier-field">
      Sheet
      <select
        className="hier-select"
        value={vm.sheetIndex}
        disabled={vm.busy}
        onChange={(event) => vm.chooseSheet(Number(event.target.value))}
      >
        {vm.sheets.map((entry, i) => (
          <option key={i} value={i}>
            {entry.name}
          </option>
        ))}
      </select>
    </label>
  );
}

function ColumnPickers({ vm, mode }: Shown) {
  const headers = vm.sheets[vm.sheetIndex]?.headers ?? [];
  return (
    <div className="qa-import__mapping">
      {IMPORT_FIELDS[mode].map(({ key, label }) => (
        <label className="hier-field" key={key}>
          {label}
          <select
            className="hier-select"
            value={vm.mapping[key] ?? -1}
            disabled={vm.busy}
            onChange={(event) =>
              vm.setMapping({
                ...vm.mapping,
                [key]: Number(event.target.value),
              })
            }
          >
            <option value={-1}>
              {isRequired(key) ? 'Choose a column' : 'Not included'}
            </option>
            {headers.map((header, i) => (
              <option key={i} value={i}>
                {header || `Column ${String(i + 1)}`}
              </option>
            ))}
          </select>
        </label>
      ))}
    </div>
  );
}

function PreviewTable({ vm, mode }: Shown) {
  const columns = IMPORT_FIELDS[mode].filter(
    ({ key }) => (vm.mapping[key] ?? -1) >= 0,
  );
  const { rows } = vm.preview;
  if (rows.length === 0) return null;
  return (
    <>
      <p className="qa-import__count">
        {counted(rows.length, COPY[mode].row)} in{' '}
        {counted(countGroups(rows), COPY[mode].group)}
      </p>
      <div className="qa-import__table">
        <table>
          <caption className="sr-only">What will be imported</caption>
          <thead>
            <tr>
              {columns.map(({ key, label }) => (
                <th key={key} scope="col">
                  {label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.row}>
                {columns.map(({ key }) => (
                  <td key={key} data-field={key}>
                    {row[key]}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}

function Mapping({ vm, mode }: Shown) {
  if (vm.sheets.length === 0) return null;
  return (
    <>
      <SheetPicker vm={vm} />
      <ColumnPickers vm={vm} mode={mode} />
      {vm.blankGroups ? (
        <label className="qa-import__carry">
          <input
            type="checkbox"
            checked={vm.carryGroup}
            disabled={vm.busy}
            onChange={(event) => vm.setCarryGroup(event.target.checked)}
          />{' '}
          When {IMPORT_FIELDS[mode][0]?.label} is blank, use the one above it
        </label>
      ) : null}
      {vm.preview.errors.length ? (
        <ul role="alert" className="qa-import__errors">
          {vm.preview.errors.slice(0, 20).map((error) => (
            <li key={error}>{error}</li>
          ))}
        </ul>
      ) : null}
      <PreviewTable vm={vm} mode={mode} />
    </>
  );
}

function StoryTarget({
  vm,
  stories,
}: Readonly<{ vm: Vm; stories: ImportStory[] }>) {
  return (
    <label className="hier-field">
      Import into user story
      <select
        className="hier-select"
        value={vm.story?.itemId ?? ''}
        disabled={vm.busy}
        onChange={(event) => vm.setStoryId(event.target.value)}
      >
        {stories.map((story) => (
          <option key={story.itemId} value={story.itemId}>
            {story.label}
          </option>
        ))}
      </select>
    </label>
  );
}

function ImportFile({ vm, mode }: Shown) {
  return (
    <label className="hier-field">
      {COPY[mode].file}
      <input
        type="file"
        accept={importFileAccept(mode)}
        disabled={vm.busy}
        onClick={(event) => {
          event.currentTarget.value = '';
        }}
        onChange={(event) => {
          const file = event.target.files?.[0];
          if (file) void vm.upload(file);
        }}
      />
    </label>
  );
}

function Feedback({ vm }: Readonly<{ vm: Vm }>) {
  return (
    <>
      {vm.error ? <p role="alert">{vm.error}</p> : null}
      {vm.success ? <p role="status">{vm.success}</p> : null}
      {vm.busy ? <p role="status">Processing...</p> : null}
    </>
  );
}

export function QaImportDialog({
  vm,
  mode,
  stories = NO_STORIES,
}: Shown & Readonly<{ stories?: ImportStory[] }>) {
  const copy = COPY[mode];
  return (
    <Dialog open={vm.open} onClose={vm.close} title={copy.title} size="wide">
      <div className="hier-dialog-form qa-import">
        <div className="hier-dialog-body">
          <p className="qa-import__intro">
            {copy.formats}{' '}
            <a
              className="inline-link"
              href={`data:text/csv;charset=utf-8,${encodeURIComponent(copy.template)}`}
              download={copy.fileName}
            >
              Download the template
            </a>
          </p>
          <p className="qa-import__intro">{copy.description}</p>
          {mode === 'test-cases' ? (
            <StoryTarget vm={vm} stories={stories} />
          ) : null}
          <ImportFile vm={vm} mode={mode} />
          <Feedback vm={vm} />
          <Mapping vm={vm} mode={mode} />
        </div>
        <div className="hier-dialog-footer">
          <div className="hier-dialog-actions">
            <button
              type="button"
              className="ghost-button"
              disabled={vm.busy}
              onClick={vm.close}
            >
              Close
            </button>
            {vm.sheets.length > 0 ? (
              <button
                type="button"
                className="primary-button"
                disabled={!vm.canSave}
                onClick={() => void vm.save()}
              >
                Import {counted(vm.preview.rows.length, copy.row)}
              </button>
            ) : null}
          </div>
        </div>
      </div>
    </Dialog>
  );
}

export function QaImportControl({
  projectId,
  mode,
  stories = NO_STORIES,
  onImported,
}: Readonly<{
  projectId: string;
  mode: ImportMode;
  stories?: ImportStory[];
  onImported: () => void;
}>) {
  const vm = useQaImportViewModel(projectId, mode, stories, onImported);
  return (
    <>
      <button type="button" className="ghost-button" onClick={vm.show}>
        {COPY[mode].title}
      </button>
      <QaImportDialog vm={vm} mode={mode} stories={stories} />
    </>
  );
}
