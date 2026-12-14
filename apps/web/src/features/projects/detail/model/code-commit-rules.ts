import type {
  RepoFileCommits,
  RepoPathCommit,
} from '../data/project-workspace-api';

export function commitCountLabel(count: number): string {
  return `${count.toLocaleString('en-US')} ${count === 1 ? 'Commit' : 'Commits'}`;
}

export interface BrowseCommit {
  sha: string;
  shortSha: string;
  branch: string | null;
}

export function browseCommitBackLabel(branch: string | null): string {
  return branch ? `Back to ${branch}` : 'Back to the branch';
}

export function browseCommitRef(commit: BrowseCommit | null): string | null {
  return commit ? commit.sha : null;
}

export function browseCommitBranch(commit: BrowseCommit | null): string | null {
  return commit ? commit.branch : null;
}

export function entryCommit(
  commits: RepoFileCommits | null,
  path: string,
): RepoPathCommit | null {
  return commits?.entries[path] ?? null;
}

export function commitAuthorLabel(
  commit: Pick<RepoPathCommit, 'authorLogin' | 'authorName'>,
): string {
  return commit.authorLogin ?? commit.authorName ?? 'Unknown author';
}
