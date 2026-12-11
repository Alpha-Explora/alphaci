import type { ProjectCommitsResponse } from '@/shared/api/contracts';

export const COMMITS_PAGE_SIZE = 30;

export const PROMOTION_BRANCHES: ReadonlyArray<string> = ['dev', 'uat', 'main'];

export interface CommitRow {
  sha: string;
  shortSha: string;
  title: string;
  author: string;
  authoredAt: string;
  pullRequestNumber: number | null;
  directPush: boolean;
  alphaciSetup: boolean;
}

export interface CommitsPage {
  branch: string | null;
  branches: string[];
  items: CommitRow[];
  next: string | null;
}

function record(value: unknown): Record<string, unknown> | null {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function text(value: unknown): string | null {
  return typeof value === 'string' && value.trim() ? value.trim() : null;
}

function positiveInteger(value: unknown): number | null {
  return typeof value === 'number' && Number.isInteger(value) && value > 0
    ? value
    : null;
}

export function commitTitle(message: string | null | undefined): string {
  const line = (message ?? '')
    .split(/\r?\n/)
    .map((part) => part.trim())
    .find((part) => part.length > 0);
  return line ?? '(no message)';
}

export function commitAuthor(
  login: string | null | undefined,
  name: string | null | undefined,
): string {
  return text(login) ?? text(name) ?? 'Unknown author';
}

export function shortShaOf(sha: string, shortSha?: string | null): string {
  return text(shortSha) ?? sha.slice(0, 7);
}

const ALPHACI_BOT = /^alphaci[\w.-]*\[bot\]$/i;

export function isAlphaciBot(
  login: string | null | undefined,
  name: string | null | undefined,
): boolean {
  return ALPHACI_BOT.test(text(login) ?? text(name) ?? '');
}

export function isDirectPush(
  branch: string | null,
  pullRequestNumber: number | null,
  alphaciSetup = false,
): boolean {
  return (
    !alphaciSetup &&
    pullRequestNumber === null &&
    branch !== null &&
    PROMOTION_BRANCHES.includes(branch)
  );
}

function rowFrom(value: unknown, branch: string | null): CommitRow | null {
  const raw = record(value);
  const sha = text(raw?.sha);
  if (!raw || !sha) return null;
  const pullRequestNumber = positiveInteger(raw.pullRequestNumber);
  const alphaciSetup = isAlphaciBot(
    text(raw.authorLogin),
    text(raw.authorName),
  );
  return {
    sha,
    shortSha: shortShaOf(sha, text(raw.shortSha)),
    title: commitTitle(text(raw.message)),
    author: commitAuthor(text(raw.authorLogin), text(raw.authorName)),
    authoredAt: text(raw.authoredAt) ?? '',
    pullRequestNumber,
    directPush: isDirectPush(branch, pullRequestNumber, alphaciSetup),
    alphaciSetup: alphaciSetup && pullRequestNumber === null,
  };
}

function branchNames(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  const names = value.map(text).filter((name): name is string => name !== null);
  return [...new Set(names)];
}

export function normalizeCommitsPage(
  value: ProjectCommitsResponse | unknown,
): CommitsPage {
  const raw = record(value);
  const branch = text(raw?.branch);
  const items = Array.isArray(raw?.items) ? raw.items : [];
  return {
    branch,
    branches: branchNames(raw?.branches),
    items: items
      .map((item) => rowFrom(item, branch))
      .filter((row): row is CommitRow => row !== null),
    next: text(raw?.next),
  };
}

export function appendCommitsPage(
  current: CommitsPage,
  page: CommitsPage,
): CommitsPage {
  const seen = new Set(current.items.map((row) => row.sha));
  return {
    ...current,
    items: [
      ...current.items,
      ...page.items.filter((row) => !seen.has(row.sha)),
    ],
    next: page.next,
  };
}

export function branchOptions(
  branches: ReadonlyArray<string>,
  current: string | null,
): string[] {
  const all =
    current && !branches.includes(current)
      ? [...branches, current]
      : [...branches];
  const promotion = PROMOTION_BRANCHES.filter((name) => all.includes(name));
  return current && !promotion.includes(current)
    ? [...promotion, current]
    : promotion;
}

export const ALPHACI_SETUP_LABEL = 'ALPHACI setup';

export function commitsEmptyMessage(branch: string | null): string {
  return branch ? `No commits on ${branch} yet.` : 'No commits yet.';
}

export function commitPullRequestLabel(pullRequestNumber: number): string {
  return `Open pull request #${pullRequestNumber} in Pull requests`;
}

export function commitsLoadMoreLabel(loading: boolean): string {
  return loading ? 'Loading...' : 'Load more';
}

export function shaCopyLabel(shortSha: string, copied: boolean): string {
  return copied ? 'Copied' : shortSha;
}
