// oxlint-disable-next-line eslint/no-control-regex -- ANSI escapes start with the ESC control character
const ANSI = /\u001B\[[\d;]*m/g;

const TIMESTAMP = /^(\d{4}-\d{2}-\d{2}T[\d:.]+Z)\s?/;

const GROUP_START = '##[group]';
const GROUP_END = '##[endgroup]';

const EXIT_CODE = /Process completed with exit code (\d+)/;
const POST_JOB = /^Post job cleanup\.?$/;

export type JobLogSeverity = 'error' | 'warning' | 'plain';

export interface JobLogLine {
  text: string;
  severity: JobLogSeverity;
}

export interface JobLogSection {
  title: string;
  command: string | null;
  lines: JobLogLine[];
  failed: boolean;
  durationSeconds: number | null;
}

interface SectionDraft {
  title: string;
  command: string | null;
  lines: JobLogLine[];
  failed: boolean;
  firstAt: number | null;
  lastAt: number | null;
  inPreamble: boolean;
}

function draft(title: string): SectionDraft {
  return {
    title,
    command: title.startsWith('Run ') ? title.slice(4).trim() : null,
    lines: [],
    failed: false,
    firstAt: null,
    lastAt: null,
    inPreamble: false,
  };
}

function severityOf(text: string): JobLogSeverity {
  if (text.startsWith('##[error]')) return 'error';
  if (text.startsWith('##[warning]')) return 'warning';
  return 'plain';
}

function stripMarkers(text: string): string {
  return text.replace(/^##\[(error|warning|notice|command|debug)\]/, '');
}

function finish(section: SectionDraft): JobLogSection {
  const durationSeconds =
    section.firstAt !== null && section.lastAt !== null
      ? Math.max(0, Math.round((section.lastAt - section.firstAt) / 1000))
      : null;

  return {
    title: section.title,
    command: section.command,
    lines: trimBlankEdges(section.lines),
    failed: section.failed,
    durationSeconds,
  };
}

function trimBlankEdges(lines: JobLogLine[]): JobLogLine[] {
  let start = 0;
  let end = lines.length;
  while (start < end && lines[start].text.trim() === '') start += 1;
  while (end > start && lines[end - 1].text.trim() === '') end -= 1;
  return lines.slice(start, end);
}

function readLine(rawLine: string): { at: number; body: string } {
  const clean = rawLine.replace(ANSI, '');
  const stamp = TIMESTAMP.exec(clean);

  return {
    at: stamp ? Date.parse(stamp[1]) : NaN,
    body: stamp ? clean.slice(stamp[0].length) : clean,
  };
}

function stamp(section: SectionDraft, at: number): void {
  if (Number.isNaN(at)) return;
  section.firstAt ??= at;
  section.lastAt = at;
}

function openGroup(body: string, at: number): SectionDraft {
  const section = draft(body.slice(GROUP_START.length).trim());
  section.inPreamble = true;
  stamp(section, at);
  return section;
}

function appendLine(section: SectionDraft, body: string): void {
  const severity = severityOf(body);
  const exit = EXIT_CODE.exec(body);
  if (severity === 'error' || (exit && exit[1] !== '0')) {
    section.failed = true;
  }

  section.lines.push({ text: stripMarkers(body), severity });
}

export function parseJobLog(raw: string): JobLogSection[] {
  const sections: JobLogSection[] = [];
  let current = draft('Job start');

  for (const rawLine of raw.split(/\r?\n/)) {
    const { at, body } = readLine(rawLine);
    stamp(current, at);

    if (body.startsWith(GROUP_START)) {
      if (current.lines.length > 0) sections.push(finish(current));
      current = openGroup(body, at);
      continue;
    }

    if (body.startsWith(GROUP_END)) {
      current.inPreamble = false;
      continue;
    }

    if (POST_JOB.test(body.trim())) {
      if (current.lines.length > 0) sections.push(finish(current));
      current = draft('Post job cleanup');
      stamp(current, at);
      continue;
    }

    if (!current.inPreamble) appendLine(current, body);
  }

  if (current.lines.length > 0) sections.push(finish(current));

  return sections.filter((section) => section.lines.length > 0);
}
