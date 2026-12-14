export type RevisionType = 'major' | 'minor' | 'patch';

export const REVISION_TYPES: readonly RevisionType[] = [
  'major',
  'minor',
  'patch',
];

export interface IterationVersion {
  major: number;
  minor: number;
  patch: number;
}

export function nextIterationVersion(
  previous: IterationVersion | null,
  revision: RevisionType,
): IterationVersion {
  if (!previous) return { major: 1, minor: 0, patch: 0 };
  if (revision === 'major')
    return { major: previous.major + 1, minor: 0, patch: 0 };
  if (revision === 'minor') {
    return { major: previous.major, minor: previous.minor + 1, patch: 0 };
  }
  return {
    major: previous.major,
    minor: previous.minor,
    patch: previous.patch + 1,
  };
}

export function versionLabel(version: IterationVersion): string {
  return `v${String(version.major)}.${String(version.minor)}.${String(version.patch)}`;
}
