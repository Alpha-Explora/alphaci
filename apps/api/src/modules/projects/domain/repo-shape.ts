export const REPO_SHAPES = [
  'standalone',
  'mono',
  'multi',
  'microservices',
] as const;

export type RepoShape = (typeof REPO_SHAPES)[number];

export function repoShapeOf(repoShape: string | null | undefined): RepoShape {
  return REPO_SHAPES.find((shape) => shape === repoShape) ?? 'standalone';
}
