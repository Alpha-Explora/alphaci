export interface ApiProxyRewrite {
  source: string;
  destination: string;
}

export function apiProxyRewrites(
  target: string | undefined,
): ApiProxyRewrite[] {
  const raw = target?.trim();
  if (!raw) return [];

  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw new Error(
      `API_PROXY_TARGET must be an absolute backend origin (got "${raw}").`,
    );
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') {
    throw new Error(`API_PROXY_TARGET must use http or https (got "${raw}").`);
  }

  const origin = `${url.origin}${url.pathname.replace(/\/+$/, '').replace(/\/api\/v1$/, '')}`;
  return [{ source: '/api/v1/:path*', destination: `${origin}/api/v1/:path*` }];
}
