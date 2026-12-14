import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { extname, join } from 'node:path';

import ts from 'typescript';

export const REPO_ROOT = join(import.meta.dirname, '..', '..');

const SOURCE_PATTERNS = ['*.ts', '*.tsx', '*.js', '*.jsx', '*.cjs', '*.mjs'];
const OUT_OF_SCOPE = [/^docs\//];

const DIRECTIVE = new RegExp(
  [
    String.raw`^\s*(?:eslint|eslint-disable|eslint-enable|eslint-disable-line|eslint-disable-next-line|eslint-env)\b`,
    String.raw`^\s*(?:oxlint-disable|oxlint-enable|oxlint-disable-line|oxlint-disable-next-line)\b`,
    String.raw`^\s*(?:stylelint-disable|stylelint-enable|stylelint-disable-next-line)\b`,
    String.raw`^\s*(?:global|globals|exported)\s`,
    String.raw`^\s*@ts-(?:expect-error|ignore|nocheck|check)\b`,
    String.raw`^\s*prettier-ignore\b`,
    String.raw`^\s*(?:istanbul|c8|v8) ignore\b`,
    String.raw`^\s*@(?:jest|vitest)-environment\b`,
    String.raw`^\s*webpack[A-Z]\w*:`,
    String.raw`^\s*[#@]__(?:PURE|NO_SIDE_EFFECTS)__\s*$`,
    String.raw`^/\s*<reference\b`,
    String.raw`^\s*<reference\b`,
  ].join('|'),
);

const GENERATED = new RegExp(
  [
    String.raw`^\s*Generated (?:from|by)\b`,
    String.raw`\b(?:do not edit|Do not edit|DO NOT EDIT)\b`,
    String.raw`^\s*@generated\b`,
  ].join('|'),
);

const JS_TYPE_TAG =
  /@(?:type|typedef|param\s*\{|returns?\s*\{|satisfies|template|callback|import)\b/;

const SCRIPT_KINDS = {
  '.ts': ts.ScriptKind.TS,
  '.tsx': ts.ScriptKind.TSX,
  '.js': ts.ScriptKind.JS,
  '.jsx': ts.ScriptKind.JSX,
  '.cjs': ts.ScriptKind.JS,
  '.mjs': ts.ScriptKind.JS,
};

export function listSourceFiles(paths = []) {
  const output = execFileSync(
    'git',
    ['ls-files', '--', ...(paths.length ? paths : ['.'])],
    {
      cwd: REPO_ROOT,
      encoding: 'utf8',
      maxBuffer: 64 * 1024 * 1024,
    },
  );
  return output
    .split('\n')
    .filter(Boolean)
    .filter((path) =>
      SOURCE_PATTERNS.some((pattern) => path.endsWith(pattern.slice(1))),
    )
    .filter((path) => !OUT_OF_SCOPE.some((pattern) => pattern.test(path)))
    .filter((path) => existsSync(join(REPO_ROOT, path)));
}

function body(raw) {
  if (raw.startsWith('//')) return raw.slice(2);
  return raw.slice(2, -2).replace(/^[ \t]*\*+/gm, '');
}

export function isDirective(raw, fileName) {
  const text = body(raw);
  if (DIRECTIVE.test(text) || GENERATED.test(text)) return true;
  const isJs = !['.ts', '.tsx'].includes(extname(fileName));
  return isJs && raw.startsWith('/**') && JS_TYPE_TAG.test(text);
}

function lineStarts(text) {
  const starts = [0];
  for (let index = 0; index < text.length; index += 1) {
    if (text[index] === '\n') starts.push(index + 1);
  }
  return starts;
}

function lineOf(starts, position) {
  let low = 0;
  let high = starts.length - 1;
  while (low < high) {
    const middle = (low + high + 1) >> 1;
    if (starts[middle] <= position) low = middle;
    else high = middle - 1;
  }
  return low;
}

function isJsDocNode(node) {
  return (
    node.kind >= ts.SyntaxKind.FirstJSDocNode &&
    node.kind <= ts.SyntaxKind.LastJSDocNode
  );
}

export function scanComments(text, fileName) {
  const kind = SCRIPT_KINDS[extname(fileName)] ?? ts.ScriptKind.TS;
  const source = ts.createSourceFile(
    fileName,
    text,
    ts.ScriptTarget.Latest,
    true,
    kind,
  );
  const ranges = new Map();
  const emptyJsxExpressions = [];
  const jsxTexts = [];
  const collect = (position) => {
    for (const range of ts.getLeadingCommentRanges(text, position) ?? [])
      ranges.set(range.pos, range);
  };
  const collectTrailing = (position) => {
    for (const range of ts.getTrailingCommentRanges(text, position) ?? [])
      ranges.set(range.pos, range);
  };
  const visit = (node) => {
    if (isJsDocNode(node)) return;
    if (node.kind === ts.SyntaxKind.JsxExpression && !node.expression) {
      emptyJsxExpressions.push({ start: node.getStart(source), end: node.end });
    }
    const children = node.getChildren(source);
    if (children.length === 0) {
      if (node.kind === ts.SyntaxKind.JsxText) {
        jsxTexts.push({ start: node.pos, end: node.end });
        return;
      }
      collect(node.pos);
      collectTrailing(node.end);
      return;
    }
    for (const child of children) visit(child);
  };
  visit(source);

  const starts = lineStarts(text);
  const comments = [...ranges.values()]
    .filter(
      (range) =>
        !jsxTexts.some(
          (jsxText) => jsxText.start <= range.pos && range.pos < jsxText.end,
        ),
    )
    .sort((left, right) => left.pos - right.pos)
    .map((range) => {
      const raw = text.slice(range.pos, range.end);
      const container = emptyJsxExpressions.find(
        (expression) =>
          expression.start <= range.pos && range.end <= expression.end,
      );
      const start = container?.start ?? range.pos;
      const end = container?.end ?? range.end;
      const line = lineOf(starts, start);
      const endLine = lineOf(starts, end - 1);
      const before = text.slice(starts[line], start);
      const lineEnd =
        endLine + 1 < starts.length ? starts[endLine + 1] - 1 : text.length;
      const after = text.slice(end, lineEnd);
      return {
        start,
        end,
        line: line + 1,
        endLine: endLine + 1,
        raw,
        directive: isDirective(raw, fileName),
        generated: GENERATED.test(body(raw)),
        ownLines: before.trim() === '' && after.trim() === '',
      };
    });
  return mergeLineRuns(comments, text);
}

function isLineRun(previous, next) {
  return (
    previous.raw.startsWith('//') &&
    next.raw.startsWith('//') &&
    previous.ownLines &&
    next.ownLines &&
    (!previous.directive || previous.generated) &&
    (!next.directive || next.generated) &&
    next.line === previous.endLine + 1
  );
}

function mergeLineRuns(comments, text) {
  const merged = [];
  for (const comment of comments) {
    const previous = merged.at(-1);
    if (previous && isLineRun(previous, comment)) {
      merged[merged.length - 1] = {
        ...previous,
        end: comment.end,
        endLine: comment.endLine,
        raw: text.slice(previous.start, comment.end),
        directive: previous.directive || comment.directive,
        generated: previous.generated || comment.generated,
      };
    } else {
      merged.push(comment);
    }
  }
  return merged;
}

export function proseComments(text, fileName) {
  return scanComments(text, fileName).filter((comment) => !comment.directive);
}

export function readSource(path) {
  return readFileSync(join(REPO_ROOT, path), 'utf8');
}

export function linesShed(comments) {
  return comments
    .filter((comment) => comment.ownLines)
    .reduce((total, comment) => total + comment.endLine - comment.line + 1, 0);
}
