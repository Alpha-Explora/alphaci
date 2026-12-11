export type CanonicalRepoShape =
  'standalone' | 'monorepo' | 'microservices' | 'multi-repo';

export function normalizeRepoShape(
  repoShape: string | null | undefined,
): CanonicalRepoShape {
  switch (repoShape) {
    case 'mono':
    case 'monorepo':
      return 'monorepo';
    case 'multi':
    case 'multi-repo':
      return 'multi-repo';
    case 'microservices':
      return 'microservices';
    default:
      return 'standalone';
  }
}
