export type CloneMethod = 'https' | 'ssh' | 'cli';

export interface CloneMethodOption {
  id: CloneMethod;
  label: string;
}

export const CLONE_METHODS: ReadonlyArray<CloneMethodOption> = [
  { id: 'https', label: 'HTTPS' },
  { id: 'ssh', label: 'SSH' },
  { id: 'cli', label: 'GitHub CLI' },
];

const DEFAULT_HOST = 'github.com';
const FULL_NAME = /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/;

export function repositoryHost(repoUrl: string | null | undefined): string {
  if (!repoUrl) return DEFAULT_HOST;
  try {
    const host = new URL(repoUrl).host;
    return host || DEFAULT_HOST;
  } catch {
    return DEFAULT_HOST;
  }
}

export function cloneValue(
  method: CloneMethod,
  repoFullName: string | null | undefined,
  repoUrl?: string | null,
): string | null {
  const name = repoFullName?.trim() ?? '';
  if (!FULL_NAME.test(name)) return null;
  const host = repositoryHost(repoUrl);
  if (method === 'https') return `https://${host}/${name}.git`;
  if (method === 'ssh') return `git@${host}:${name}.git`;
  return host === DEFAULT_HOST
    ? `gh repo clone ${name}`
    : `gh repo clone ${host}/${name}`;
}

export function cloneMethodOption(method: CloneMethod): CloneMethodOption {
  return (
    CLONE_METHODS.find((option) => option.id === method) ?? CLONE_METHODS[0]
  );
}

export function cloneNoun(method: CloneMethod): 'URL' | 'command' {
  return method === 'cli' ? 'command' : 'URL';
}

export function nextCloneMethodIndex(
  index: number,
  key: string,
  count = CLONE_METHODS.length,
): number | null {
  const last = count - 1;
  if (key === 'ArrowRight') return index >= last ? 0 : index + 1;
  if (key === 'ArrowLeft') return index <= 0 ? last : index - 1;
  if (key === 'Home') return 0;
  if (key === 'End') return last;
  return null;
}
