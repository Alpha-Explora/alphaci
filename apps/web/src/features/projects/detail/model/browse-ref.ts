import { WORKING_BRANCH } from '@/shared/api/pipeline-branches';

export function browseRefFor(
  branches: readonly string[],
  defaultBranch: string,
): string {
  if (branches.includes(defaultBranch)) return defaultBranch;
  if (branches.includes(WORKING_BRANCH)) return WORKING_BRANCH;
  return branches[0] ?? defaultBranch;
}
