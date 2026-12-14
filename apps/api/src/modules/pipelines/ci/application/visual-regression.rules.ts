export const VISUAL_MAX_PNG_BYTES = 3 * 1024 * 1024;

export const VISUAL_MAX_SNAPSHOTS_PER_RUN = 60;

export const VISUAL_NAME_MAX_LENGTH = 120;

export const VISUAL_BASELINE_BROWSER = 'chromium';

export const VISUAL_INHERIT_FROM_BRANCH = 'uat';

export const VISUAL_NAME_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._-]{0,115}\.png$/;

export function isSafeSnapshotName(name: unknown): name is string {
  return typeof name === 'string' && VISUAL_NAME_PATTERN.test(name);
}

export const VISUAL_BROWSER_PATTERN = /^[a-z0-9_-]{1,32}$/;

const PNG_MAGIC = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

export function hasPngSignature(bytes: Uint8Array): boolean {
  return (
    bytes.length >= PNG_MAGIC.length &&
    PNG_MAGIC.every((byte, index) => bytes[index] === byte)
  );
}

export function baselineBranchesFor(branch: string): string[] {
  return branch === 'main' ? ['main', VISUAL_INHERIT_FROM_BRANCH] : [branch];
}
