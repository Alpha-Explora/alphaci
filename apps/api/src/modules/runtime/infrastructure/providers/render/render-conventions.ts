import { HOSTED_BRANCHES } from '#kernel/config/pipeline-branches';

const IMAGE_REGISTRY = 'ghcr.io';

export const RENDER_SERVICE_BRANCHES = HOSTED_BRANCHES;

export type RenderServiceBranch = (typeof RENDER_SERVICE_BRANCHES)[number];

export function isRenderServiceBranch(
  branchName: string | null | undefined,
): branchName is RenderServiceBranch {
  return (RENDER_SERVICE_BRANCHES as readonly string[]).includes(
    (branchName ?? '').trim(),
  );
}

export function renderBranchFor(
  branchName: string | null | undefined,
): RenderServiceBranch {
  return isRenderServiceBranch(branchName)
    ? (branchName.trim() as RenderServiceBranch)
    : RENDER_SERVICE_BRANCHES[0];
}

function baseProjectName(projectName: string | null | undefined): string {
  return (projectName ?? '')
    .trim()
    .replace(/-(test|dev|uat|main|production)$/i, '');
}

function sanitize(value: string): string {
  return value
    .toLowerCase()
    .replaceAll(/[^a-z0-9._-]+/g, '-')
    .replaceAll(/^-+|-+$/g, '');
}

export function renderImageName(input: {
  slot: string;
  branchName: RenderServiceBranch;
  projectName?: string | null | undefined;
}): string {
  const base = baseProjectName(input.projectName) || input.slot;
  return sanitize(`alphaci-${input.slot}-${input.branchName}-${base}`);
}

export function renderImageRepository(input: {
  repoFullName: string;
  slot: string;
  branchName: RenderServiceBranch;
  projectName?: string | null | undefined;
}): string | null {
  const [owner] = input.repoFullName.split('/');
  if (!owner) return null;
  return `${IMAGE_REGISTRY}/${owner.toLowerCase()}/${renderImageName(input)}`;
}

export function renderImageUrl(input: {
  repoFullName: string;
  slot: string;
  branchName: RenderServiceBranch;
  projectName?: string | null | undefined;
}): string | null {
  const repository = renderImageRepository(input);
  return repository ? `${repository}:${input.branchName}` : null;
}
