import type { ImportStoryRow, StoryImportResult } from '@/shared/api/contracts';
import { BACKLOG_PRIORITIES } from './backlog-schedule-rules';
import type {
  ImportMapping,
  ImportMode,
  ImportRow,
  ImportSheet,
} from './qa-import-types';
import type { BacklogPriority } from './requirement-types';

export const IMPORT_MAX_BYTES = 2 * 1024 * 1024;
const SHEET_FILE = /\.(xlsx|csv|tsv)$/i;
const PLAYWRIGHT_FILE = /\.(json|[cm]?[jt]sx?)$/i;

export interface ImportField {
  key: keyof ImportMapping;
  label: string;
  aliases: readonly string[];
  limit: number;
}

export const IMPORT_FIELDS: Readonly<
  Record<ImportMode, readonly ImportField[]>
> = {
  requirements: [
    {
      key: 'group',
      label: 'Feature',
      aliases: ['feature', 'requirement', 'epic', 'group'],
      limit: 200,
    },
    {
      key: 'title',
      label: 'User story',
      aliases: ['user story', 'story', 'item', 'title', 'summary'],
      limit: 300,
    },
    {
      key: 'details',
      label: 'Acceptance criteria',
      aliases: ['acceptance criteria', 'criteria'],
      limit: 4000,
    },
    { key: 'priority', label: 'Priority', aliases: ['priority'], limit: 4000 },
    {
      key: 'dueDate',
      label: 'Due date',
      aliases: ['due date', 'due', 'deadline'],
      limit: 4000,
    },
  ],
  'test-cases': [
    {
      key: 'group',
      label: 'Category',
      aliases: ['category', 'group'],
      limit: 120,
    },
    {
      key: 'title',
      label: 'Test case',
      aliases: ['test case', 'test', 'title'],
      limit: 300,
    },
    {
      key: 'details',
      label: 'Expected result',
      aliases: ['expected result', 'expected'],
      limit: 2000,
    },
  ],
};

const GROUP_LIMITS: Readonly<
  Record<ImportMode, { groups: string; rows: string; max: number }>
> = {
  requirements: { groups: 'Features', rows: 'stories', max: 200 },
  'test-cases': { groups: 'categories', rows: 'test cases', max: 50 },
};

export function isRequired(key: keyof ImportMapping): boolean {
  return key === 'group' || key === 'title';
}

export function importFileAccept(mode: ImportMode): string {
  return mode === 'test-cases'
    ? '.xlsx,.csv,.tsv,.ts,.js,.mjs,.cjs,.json'
    : '.xlsx,.csv,.tsv';
}

export function importFileProblem(
  file: { name: string; size: number },
  mode: ImportMode,
): string | null {
  const playwright = mode === 'test-cases' && PLAYWRIGHT_FILE.test(file.name);
  if (
    file.size <= IMPORT_MAX_BYTES &&
    (SHEET_FILE.test(file.name) || playwright)
  )
    return null;
  return mode === 'test-cases'
    ? 'Choose an XLSX, CSV or TSV file, or a Playwright spec or JSON report, up to 2 MB.'
    : 'Choose an XLSX, CSV or TSV file up to 2 MB.';
}

export function initialMapping(
  sheet: ImportSheet,
  mode: ImportMode,
): ImportMapping {
  const headers = sheet.headers.map((header) => header.toLowerCase().trim());
  const mapping: ImportMapping = { group: -1, title: -1, details: -1 };
  for (const { key, aliases } of IMPORT_FIELDS[mode])
    mapping[key] = headers.findIndex((header) => aliases.includes(header));
  return mapping;
}

function validMapping(mapping: ImportMapping): boolean {
  const used = Object.values(mapping).filter((index: number) => index >= 0);
  return (
    mapping.group >= 0 &&
    mapping.title >= 0 &&
    new Set(used).size === used.length
  );
}

function cellAt(cells: string[], index: number | undefined): string {
  return index === undefined || index < 0 ? '' : (cells[index]?.trim() ?? '');
}

type DateOrder = 'day' | 'month' | null;
const LOCAL_DATE = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/;

function dateOrder(values: readonly string[]): DateOrder {
  const dates = values.flatMap((value) => {
    const parts = LOCAL_DATE.exec(value);
    return parts ? [{ first: Number(parts[1]), second: Number(parts[2]) }] : [];
  });
  const dayFirst = dates.some(({ first }) => first > 12);
  const monthFirst = dates.some(({ second }) => second > 12);
  if (dayFirst === monthFirst) return null;
  return dayFirst ? 'day' : 'month';
}

function dateOnly(value: string, order: DateOrder): string {
  const parts = LOCAL_DATE.exec(value);
  if (!parts) return value.replace(/^(\d{4}-\d{2}-\d{2})T.*$/, '$1');
  const [, first = '', second = '', year = ''] = parts;
  if (!order && first !== second) return value;
  const [day, month] = order === 'month' ? [second, first] : [first, second];
  return `${year}-${month.padStart(2, '0')}-${day.padStart(2, '0')}`;
}

function dateProblem(value: string): string {
  return LOCAL_DATE.test(value)
    ? `"${value}" could be day first or month first. Write the due date as YYYY-MM-DD.`
    : 'Write the due date as YYYY-MM-DD.';
}

function mappedRow(
  cells: string[],
  row: number,
  mapping: ImportMapping,
  mode: ImportMode,
  previousGroup: string,
  order: DateOrder,
): ImportRow {
  const entry: ImportRow = {
    row,
    group: cellAt(cells, mapping.group) || previousGroup,
    title: cellAt(cells, mapping.title),
    details: cellAt(cells, mapping.details),
  };
  if (mode === 'test-cases') return entry;
  return {
    ...entry,
    priority: cellAt(cells, mapping.priority).toLowerCase(),
    dueDate: dateOnly(cellAt(cells, mapping.dueDate), order),
  };
}

function isPriority(value: string): value is BacklogPriority {
  return (BACKLOG_PRIORITIES as readonly string[]).includes(value);
}

function isRealDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(value);
}

function rowProblem(entry: ImportRow, mode: ImportMode): string | null {
  const fields = IMPORT_FIELDS[mode];
  const missing = fields.filter(({ key }) => isRequired(key) && !entry[key]);
  if (missing.length > 0)
    return `${missing.map(({ label }) => label).join(' and ')} missing.`;
  const long = fields.find(
    ({ key, limit }) => (entry[key] ?? '').length > limit,
  );
  if (long)
    return `${long.label} is longer than ${String(long.limit)} characters.`;
  if (entry.priority && !isPriority(entry.priority))
    return 'Priority must be low, medium, high or urgent.';
  if (entry.dueDate && !isRealDate(entry.dueDate))
    return dateProblem(entry.dueDate);
  return null;
}

export function countGroups(rows: readonly ImportRow[]): number {
  return new Set(rows.map((row) => row.group.toLowerCase())).size;
}

function groupErrors(rows: ImportRow[], mode: ImportMode): string[] {
  const { groups, rows: things, max } = GROUP_LIMITS[mode];
  const counts = new Map<string, { name: string; count: number }>();
  for (const { group } of rows) {
    const known = counts.get(group.toLowerCase());
    counts.set(group.toLowerCase(), {
      name: known?.name ?? group,
      count: (known?.count ?? 0) + 1,
    });
  }
  const errors: string[] = [];
  if (counts.size > 20) errors.push(`Import at most 20 ${groups} at a time.`);
  for (const { name, count } of counts.values())
    if (count > max)
      errors.push(`"${name}" has more than ${String(max)} ${things}.`);
  return errors;
}

export function hasBlankGroups(
  sheet: ImportSheet | undefined,
  mapping: ImportMapping,
): boolean {
  if (!sheet || mapping.group < 0) return false;
  return sheet.rows.some(
    (cells) =>
      !cellAt(cells, mapping.group) && cells.some((cell) => cell.trim()),
  );
}

export function previewImport(
  sheet: ImportSheet | undefined,
  mapping: ImportMapping,
  mode: ImportMode,
  carryGroup: boolean,
) {
  const rows: ImportRow[] = [];
  const errors: string[] = [];
  if (!sheet) return { rows, errors };
  if (!validMapping(mapping)) {
    const [group, title] = IMPORT_FIELDS[mode];
    return {
      rows,
      errors: [
        `Choose a column for ${group!.label} and one for ${title!.label}, and use each column once.`,
      ],
    };
  }
  const order = dateOrder(
    sheet.rows.map((cells) => cellAt(cells, mapping.dueDate)),
  );
  let previousGroup = '';
  const seen = new Map<string, ImportRow>();
  for (const [index, cells] of sheet.rows.entries()) {
    if (cells.every((cell) => !cell.trim())) continue;
    const entry = mappedRow(
      cells,
      index + 2,
      mapping,
      mode,
      carryGroup ? previousGroup : '',
      order,
    );
    previousGroup = entry.group;
    const problem = rowProblem(entry, mode);
    if (problem) {
      errors.push(`Row ${String(entry.row)}: ${problem}`);
      continue;
    }
    const key = JSON.stringify([
      entry.group.toLowerCase(),
      entry.title.toLowerCase(),
    ]);
    const duplicate = seen.get(key);
    if (duplicate) {
      errors.push(
        `Row ${String(entry.row)}: this is a duplicate of row ${String(duplicate.row)}. Remove one of them.`,
      );
      continue;
    }
    seen.set(key, entry);
    rows.push(entry);
  }
  errors.push(...groupErrors(rows, mode));
  if (rows.length === 0 && errors.length === 0)
    errors.push('This sheet has no rows to import.');
  return { rows, errors };
}

export function storyRows(rows: readonly ImportRow[]): ImportStoryRow[] {
  return rows.map(({ group, title, details, priority = '', dueDate }) => ({
    feature: group,
    title,
    acceptanceCriteria: details || null,
    priority: isPriority(priority) ? priority : null,
    dueDate: dueDate || null,
  }));
}

const stories = (count: number) =>
  `${String(count)} ${count === 1 ? 'story' : 'stories'}`;

export function storyImportMessage({
  added,
  skipped,
  newFeatures,
}: StoryImportResult): string {
  if (added === 0)
    return `Nothing to add. ${skipped === 1 ? 'This story is' : `These ${stories(skipped)} are`} already on the Board.`;
  const features =
    newFeatures > 0
      ? `, with ${String(newFeatures)} new ${newFeatures === 1 ? 'Feature' : 'Features'}`
      : '';
  const kept =
    skipped > 0
      ? ` ${String(skipped)} ${skipped === 1 ? 'was' : 'were'} already on the Board and ${skipped === 1 ? 'stays' : 'stay'} as before.`
      : '';
  return `${stories(added)} added${features}.${kept}`;
}
