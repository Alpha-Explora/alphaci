import type {
  ProjectCommit,
  ProjectCommitsResponse,
} from '@/shared/api/contracts';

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

function text(value: unknown): string | null {
  return typeof value === 'string' && value.trim() ? value.trim() : null;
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

function rowFrom(commit: ProjectCommit, branch: string): CommitRow {
  const { pullRequestNumber } = commit;
  const alphaciSetup = isAlphaciBot(commit.authorLogin, commit.authorName);
  return {
    sha: commit.sha,
    shortSha: commit.shortSha,
    title: commitTitle(commit.message),
    author: commitAuthor(commit.authorLogin, commit.authorName),
    authoredAt: commit.authoredAt,
    pullRequestNumber,
    directPush: isDirectPush(branch, pullRequestNumber, alphaciSetup),
    alphaciSetup: alphaciSetup && pullRequestNumber === null,
  };
}

export function normalizeCommitsPage(
  response: ProjectCommitsResponse,
): CommitsPage {
  return {
    branch: response.branch,
    branches: response.branches,
    items: response.items.map((item) => rowFrom(item, response.branch)),
    next: response.next,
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
