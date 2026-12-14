import {
  escapeMarkdownHtml,
  markdownTableCell,
} from '#kernel/text/markdown-table-cell';

export const EM_DASH = '—';

export function isoOf(value: unknown): string | null {
  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? null : value.toISOString();
  }
  return typeof value === 'string' && value !== '' ? value : null;
}

export function textOf(value: unknown): string {
  if (typeof value === 'string') {
    return value;
  }
  if (typeof value === 'number' || typeof value === 'boolean') {
    return String(value);
  }
  return value instanceof Date ? (isoOf(value) ?? '') : '';
}

export function cell(value: unknown): string {
  const escaped = markdownTableCell(textOf(value));
  return escaped.length > 0 ? escaped : EM_DASH;
}

export function line(value: unknown): string {
  return escapeMarkdownHtml(textOf(value))
    .replace(/\s*\r?\n\s*/g, ' ')
    .trim();
}

export function fenced(value: unknown): string {
  return (
    textOf(value)
      // eslint-disable-next-line no-control-regex
      .replace(/\u001b\[[0-9;]*m/g, '')
      .replace(/```/g, '`​``')
      .trimEnd()
  );
}

export function durationText(ms: number | undefined): string {
  if (ms === undefined) {
    return EM_DASH;
  }
  return ms >= 1000 ? `${(ms / 1000).toFixed(1)} s` : `${String(ms)} ms`;
}
