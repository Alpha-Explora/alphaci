import { createHash } from 'node:crypto';

export type LinkedSlot = 'frontend' | 'backend';

export interface ServiceLinkCandidate {
  projectId: string;
  environmentId: string;
  slug: string;
  ports: ReadonlyArray<{ slot: LinkedSlot; containerPort: number }>;
  publicAddress: string | null;
}

export interface ServiceLink {
  network: string;
  env: Partial<Record<LinkedSlot, Record<string, string>>>;
  peers: Array<{ environmentId: string; slot: LinkedSlot }>;
}

export const SERVICE_LINK_AGENT_VERSION = '0.4.0';

export const SERVICE_LINK_NETWORK =
  /^alphaci-[a-f0-9]{12}-[a-z0-9][a-z0-9-]{0,23}$/;
export const SERVICE_LINK_ENV_KEY = /^[A-Z_][A-Z0-9_]*$/;

export function serviceLinkNetwork(
  backendEnvironmentId: string,
  frontendEnvironmentId: string,
  slug: string,
): string {
  const pair = createHash('sha256')
    .update(`${backendEnvironmentId}:${frontendEnvironmentId}`, 'utf8')
    .digest('hex')
    .slice(0, 12);
  const label =
    slug
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+/, '')
      .slice(0, 24)
      .replace(/-+$/, '') || 'env';
  return `alphaci-${pair}-${label}`;
}

const onlySlot = (candidate: ServiceLinkCandidate): LinkedSlot | null =>
  candidate.ports.length === 1 ? candidate.ports[0]!.slot : null;

export function deriveServiceLink(
  self: ServiceLinkCandidate,
  folderBindings: ReadonlyArray<ServiceLinkCandidate>,
): ServiceLink | null {
  const sameSlug = folderBindings.filter((item) => item.slug === self.slug);
  const backends = sameSlug.filter((item) => onlySlot(item) === 'backend');
  const frontends = sameSlug.filter((item) => onlySlot(item) === 'frontend');
  if (backends.length !== 1 || frontends.length !== 1) return null;
  const backend = backends[0]!;
  const frontend = frontends[0]!;
  if (backend.projectId === frontend.projectId) return null;
  const network = serviceLinkNetwork(
    backend.environmentId,
    frontend.environmentId,
    self.slug,
  );
  if (self.environmentId === frontend.environmentId)
    return {
      network,
      env: {
        frontend: {
          API_URL: `http://backend:${backend.ports[0]!.containerPort}`,
        },
      },
      peers: [{ environmentId: backend.environmentId, slot: 'backend' }],
    };
  if (self.environmentId === backend.environmentId) {
    const address = frontendAddress(frontend.publicAddress);
    return {
      network,
      env: address
        ? {
            backend: {
              FRONTEND_URL: address.url,
              CORS_ORIGINS: address.origin,
            },
          }
        : {},
      peers: [{ environmentId: frontend.environmentId, slot: 'frontend' }],
    };
  }
  return null;
}

function frontendAddress(
  value: string | null,
): { url: string; origin: string } | null {
  if (!value || /[\s"'\\$`]/.test(value)) return null;
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return null;
  }
  if (
    !['http:', 'https:'].includes(url.protocol) ||
    url.username ||
    url.password
  )
    return null;
  return { url: value.replace(/\/+$/, ''), origin: url.origin };
}
