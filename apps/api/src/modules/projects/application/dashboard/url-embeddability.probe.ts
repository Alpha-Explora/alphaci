import { Injectable, Logger } from '@nestjs/common';
import {
  onpremAppsHostEnding,
  resolveOnpremAppsDomain,
} from '#kernel/config/onprem-apps-domain';

export interface EmbeddabilityVerdict {
  embeddable: boolean | null;
  reason: string | null;
}

const PROBEABLE_HOST_SUFFIXES = ['.vercel.app', '.onrender.com'] as const;

function onpremHostSuffixes(): string[] {
  const apps = resolveOnpremAppsDomain();
  return ['.trycloudflare.com', ...(apps ? [onpremAppsHostEnding(apps)] : [])];
}

const SIGN_IN_REDIRECT_HOSTS = ['vercel.com'] as const;

const MAX_SAME_HOST_REDIRECTS = 3;

const PROBE_TIMEOUT_MS = 4_000;
const CACHE_TTL_MS = 5 * 60 * 1_000;
const UNREACHABLE_CACHE_TTL_MS = 15 * 1_000;
const UNREACHABLE_REASON =
  'Could not reach the deployment to check embedding support.';
const CACHE_MAX_ENTRIES = 500;

interface CacheEntry {
  verdict: EmbeddabilityVerdict;
  expiresAt: number;
}

@Injectable()
export class UrlEmbeddabilityProbe {
  private readonly logger = new Logger(UrlEmbeddabilityProbe.name);
  private readonly cache = new Map<string, CacheEntry>();

  async check(url: string | null): Promise<EmbeddabilityVerdict> {
    if (!url) {
      return { embeddable: null, reason: null };
    }

    if (!this.isProbeableUrl(url)) {
      return {
        embeddable: null,
        reason: 'This host is not checked for embedding support.',
      };
    }

    const cached = this.readCache(url);
    if (cached) {
      return cached;
    }

    const verdict = await this.probe(url);
    this.writeCache(url, verdict);
    return verdict;
  }

  private isProbeableUrl(url: string): boolean {
    let parsed: URL;
    try {
      parsed = new URL(url);
    } catch {
      return false;
    }

    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return false;
    }

    const host = parsed.hostname.toLowerCase();
    return [...PROBEABLE_HOST_SUFFIXES, ...onpremHostSuffixes()].some(
      (suffix) => host.endsWith(suffix),
    );
  }

  private async probe(url: string): Promise<EmbeddabilityVerdict> {
    try {
      let current = url;
      for (let hop = 0; hop <= MAX_SAME_HOST_REDIRECTS; hop += 1) {
        const response = await fetch(current, {
          method: 'HEAD',
          redirect: 'manual',
          signal: AbortSignal.timeout(PROBE_TIMEOUT_MS),
        });

        const next = this.sameHostRedirect(current, response);
        if (!next) {
          return this.verdictFromResponse(current, response);
        }
        current = next.href;
      }

      return {
        embeddable: null,
        reason: 'The deployment redirects too many times to check.',
      };
    } catch {
      this.logger.debug(`Embeddability probe did not complete for ${url}`);
      return {
        embeddable: null,
        reason: UNREACHABLE_REASON,
      };
    }
  }

  private sameHostRedirect(current: string, response: Response): URL | null {
    const target = this.redirectTarget(current, response);
    return target && target.host === new URL(current).host ? target : null;
  }

  private redirectTarget(current: string, response: Response): URL | null {
    const location = response.headers.get('location');
    if (response.status < 300 || response.status >= 400 || !location) {
      return null;
    }
    try {
      return new URL(location, current);
    } catch {
      return null;
    }
  }

  private verdictFromResponse(
    current: string,
    response: Response,
  ): EmbeddabilityVerdict {
    const target = this.redirectTarget(current, response);
    const signInRedirect =
      target !== null &&
      SIGN_IN_REDIRECT_HOSTS.some((host) => target.hostname === host);
    if (signInRedirect || response.status === 401 || response.status === 403) {
      return {
        embeddable: false,
        reason:
          'This deployment is behind deployment protection, so it cannot be shown inline. Open it in a new tab while signed in to the provider.',
      };
    }
    if (target) {
      return {
        embeddable: null,
        reason:
          'The deployment redirects to another site, so embedding support was not checked.',
      };
    }

    return this.verdictFromHeaders(
      response.headers.get('x-frame-options'),
      response.headers.get('content-security-policy'),
    );
  }

  private verdictFromHeaders(
    xFrameOptions: string | null,
    contentSecurityPolicy: string | null,
  ): EmbeddabilityVerdict {
    const xfo = xFrameOptions?.trim().toUpperCase();
    if (xfo === 'DENY') {
      return {
        embeddable: false,
        reason: 'The site sends X-Frame-Options: DENY.',
      };
    }
    if (xfo === 'SAMEORIGIN' || xfo?.startsWith('ALLOW-FROM')) {
      return {
        embeddable: false,
        reason: `The site restricts framing (X-Frame-Options: ${xfo}).`,
      };
    }

    const frameAncestors = this.frameAncestors(contentSecurityPolicy);
    if (frameAncestors && !frameAncestors.includes('*')) {
      return {
        embeddable: false,
        reason: "The site's Content-Security-Policy restricts framing.",
      };
    }

    return { embeddable: true, reason: null };
  }

  private frameAncestors(policy: string | null): string[] | null {
    if (!policy) {
      return null;
    }

    for (const directive of policy.split(';')) {
      const parts = directive.trim().split(/\s+/);
      const name = parts.shift()?.toLowerCase();
      if (name === 'frame-ancestors') {
        return parts.map((source) => source.toLowerCase());
      }
    }

    return null;
  }

  private readCache(url: string): EmbeddabilityVerdict | null {
    const entry = this.cache.get(url);
    if (!entry) {
      return null;
    }
    if (entry.expiresAt <= Date.now()) {
      this.cache.delete(url);
      return null;
    }
    return entry.verdict;
  }

  private writeCache(url: string, verdict: EmbeddabilityVerdict): void {
    if (this.cache.size >= CACHE_MAX_ENTRIES) {
      const oldest = this.cache.keys().next();
      if (!oldest.done) {
        this.cache.delete(oldest.value);
      }
    }
    const ttl =
      verdict.reason === UNREACHABLE_REASON
        ? UNREACHABLE_CACHE_TTL_MS
        : CACHE_TTL_MS;
    this.cache.set(url, { verdict, expiresAt: Date.now() + ttl });
  }
}
